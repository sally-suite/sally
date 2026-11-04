/**
 * Shell permission approval (DeepSeek Harness tool-bash escalation semantics,
 * de-Cordis-ized): commands are classified, non-read-only ones require user
 * approval before execution, and "always allow" decisions persist as per-user
 * command-prefix rules. A rejected approval is a normalized tool error — the
 * command does not run.
 * @module services/agent-loop/permissions
 */

import fs from 'fs/promises';
import path from 'path';
import { DATA_DIR } from '../../constants/paths';

/** User decision on one approval request. 'allow-run' approves the command
 * for the remainder of the current task (hint-driven, not persisted). */
export type ApprovalDecision = 'allow-once' | 'allow-always' | 'allow-run' | 'reject';

/** Risk bucket shown on the approval card. 'unknown' marks commands that are
 * not in any list — unclassified, could be read-only or mutating. */
export type ApprovalRisk = 'write' | 'network' | 'destructive' | 'system' | 'unknown';

/** What the loop shows the user for one gated command. */
export interface ApprovalToolRequest {
  tool: string;
  command: string;
  cwd: string;
  /** Human-readable reason this command needs approval. */
  reason: string;
  risk: ApprovalRisk;
}

/** Result of classifying one command string. */
export interface CommandAnalysis {
  needsApproval: boolean;
  reason: string;
  risk: ApprovalRisk;
}

/** Set SHELL_APPROVAL=off to disable the interactive gate (requests auto-reject). */
export function isApprovalDisabled(): boolean {
  return process.env.SHELL_APPROVAL === 'off';
}

/** A permission preset as sent by the client with each run. */
export type ClientPermissionMode = 'read-only' | 'workspace-write' | 'full-access';

/**
 * Resolve the effective permission preset for a run. In the multi-tenant
 * enterprise deployment, 'full-access' runs shell commands server-side with
 * no per-command approval — it is only allowed when ALL hold:
 *   1. SHELL_ALLOW_FULL_ACCESS=true (admin opt-in), and
 *   2. the Landlock sandbox probes as available (kernel-level FS confinement
 *      to the project directory — see tools/landlock.ts and
 *      enterprise-chat/docs/permission-mode-enterprise-design.md §3.2).
 * Anything else (including a client trying to force it, or a kernel that
 * merely *reports* >= 5.13 but lacks Landlock) downgrades to
 * 'workspace-write', which keeps the interactive approval card.
 */
export async function resolvePermissionMode(mode?: ClientPermissionMode): Promise<ClientPermissionMode> {
  if (mode === 'full-access') {
    if (process.env.SHELL_ALLOW_FULL_ACCESS !== 'true') return 'workspace-write';
    // Lazy import break: tools/landlock.ts has no dependency on permissions.ts.
    const { probeLandlock } = require('./tools/landlock') as typeof import('./tools/landlock');
    if (!(await probeLandlock())) return 'workspace-write';
  }
  return mode ?? 'workspace-write';
}

/**
 * Prefix rule remembered by "always allow" / reported in allow-run hints:
 * the first two significant tokens (basenames) of the first segment that
 * actually executes something. Segments are split on compound operators like
 * analyzeCommand does; navigation/no-op builtins (cd, export, source, .) are
 * skipped so `cd /tmp && officecli create x` scopes to "officecli create",
 * not "cd tmp". Env assignments (FOO=bar) are filtered. When nothing executes
 * (e.g. a bare `cd`), falls back to the first 60 chars of the command.
 */
export function commandPrefix(command: string): string {
  for (const segment of splitSegments(command)) {
    const tokens = segment
      .split(/\s+/)
      .filter((t) => /^[A-Za-z0-9_./@+-]+$/.test(t) && !/^[A-Za-z_][A-Za-z0-9_]*=/.test(t));
    if (tokens.length === 0) continue;
    const first = path.basename(tokens[0]).toLowerCase();
    if (first === 'cd' || first === 'export' || first === 'source' || first === '.') continue;
    return tokens.slice(0, 2).map((t) => path.basename(t)).join(' ');
  }
  return String(command ?? '').trim().slice(0, 60);
}

// ── Command classification ─────────────────────────────────────────────────

/**
 * Read-only commands that never need approval. Includes Unix commands plus
 * Windows cmd built-ins and PowerShell read-only cmdlets/aliases (matched
 * case-insensitively, since PowerShell is).
 */
const SAFE_COMMANDS = new Set([
  'ls', 'pwd', 'echo', 'printf', 'cat', 'head', 'tail', 'wc', 'grep', 'rg',
  'find', 'tree', 'stat', 'file', 'du', 'which', 'whoami', 'id', 'date',
  'uname', 'hostname', 'env', 'printenv', 'diff', 'sort', 'uniq', 'cut',
  'awk', 'true', 'false', 'test', 'basename', 'dirname', 'realpath',
  // Windows cmd read-only built-ins / tools
  'dir', 'type', 'where', 'ver', 'systeminfo', 'tasklist', 'ipconfig',
  'netstat', 'nbtstat', 'arp', 'driverquery',
  // PowerShell read-only cmdlets and aliases
  'get-childitem', 'gci', 'get-content', 'gc', 'get-item', 'get-itemproperty',
  'get-itemvalue', 'get-location', 'gl', 'test-path', 'resolve-path',
  'split-path', 'join-path', 'get-command', 'get-help', 'get-member',
  'get-date', 'get-process', 'ps', 'get-service', 'get-psdrive', 'get-psprovider',
  'get-variable', 'get-filehash', 'measure-object', 'select-string', 'sls',
  'compare-object', 'write-output', 'write-host', 'out-string', 'out-default',
  'format-table', 'ft', 'format-list', 'fl', 'format-wide', 'fw', 'get-host',
  'get-culture', 'get-uiculture', 'get-tracesource', 'get-random',
]);

/** git subcommands that only read. */
const SAFE_GIT_SUBCOMMANDS = new Set([
  'status', 'log', 'diff', 'show', 'branch', 'blame', 'remote', 'tag',
  'rev-parse', 'describe', 'ls-files', 'ls-remote',
]);

/** Commands that reach the network or install software. */
const NETWORK_COMMANDS = new Set([
  'curl', 'wget', 'ssh', 'scp', 'rsync', 'ftp', 'nc', 'telnet', 'ping',
  'npm', 'npx', 'pnpm', 'yarn', 'bun', 'pip', 'pip3', 'uv', 'brew',
  'apt', 'apt-get', 'yum', 'dnf', 'gem', 'cargo', 'go',
]);

/** Commands that delete, move, or overwrite. */
const DESTRUCTIVE_COMMANDS = new Set([
  'rm', 'rmdir', 'shred', 'truncate', 'kill', 'killall', 'pkill',
  // PowerShell/cmd equivalents (aliases)
  'remove-item', 'ri', 'del', 'erase', 'rd',
]);

/** Commands that change system state beyond the project. */
const SYSTEM_COMMANDS = new Set([
  'chmod', 'chown', 'chgrp', 'ln', 'launchctl', 'systemctl', 'service',
  'defaults', 'csrutil', 'xattr', 'diskutil', 'hdiutil', 'mv', 'cp', 'mkdir', 'touch',
  // PowerShell/cmd equivalents
  'new-item', 'ni', 'set-content', 'add-content', 'out-file', 'clear-content',
  'copy-item', 'cpi', 'copy', 'move-item', 'mi', 'move', 'rename-item', 'ren',
  'set-itemproperty', 'clear-item', 'stop-process', 'stop-service', 'restart-service',
]);

/** Split a command line into simple segments on compound operators. */
function splitSegments(command: string): string[] {
  return String(command ?? '')
    .split(/&&|\|\||;|\n|\|/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** First significant token of one segment (skips env assignments and paths). */
function firstToken(segment: string): { token: string; rest: string[] } {
  const tokens = segment.trim().split(/\s+/);
  let i = 0;
  // Skip FOO=bar style env assignments.
  while (i < tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[i])) i += 1;
  const token = path.basename(tokens[i] ?? '');
  return { token, rest: tokens.slice(i + 1) };
}

/**
 * Best-effort classification of a shell command. Any segment that is not
 * provably read-only makes the whole command require approval; command
 * substitution ($(), backticks) and file redirections are treated as
 * unanalyzable/writes respectively.
 */
export function analyzeCommand(command: string): CommandAnalysis {
  const cmd = String(command ?? '');
  if (/\$\(|`/.test(cmd)) {
    return { needsApproval: true, reason: 'contains command substitution that cannot be analyzed', risk: 'write' };
  }
  let reason = '';
  let risk: ApprovalRisk = 'write';
  // True once a segment was classified into a concrete risk bucket (or skipped
  // as provably read-only); used to avoid labeling purely-unknown commands as
  // 'write' when nothing actually writes.
  let sawConcreteRisk = false;
  for (const segment of splitSegments(cmd)) {
    const { token, rest } = firstToken(segment);
    if (!token) continue;
    // Windows shells (cmd / PowerShell) are case-insensitive; normalize so
    // `Get-ChildItem` and `get-childitem` classify identically.
    const key = token.toLowerCase();
    const restLower = rest.map((t) => t.toLowerCase());
    if (key === 'cd' || key === 'export' || key === 'source' || key === '.') continue;
    if (SAFE_COMMANDS.has(key)) continue;
    if (key === 'git' && restLower.length > 0 && SAFE_GIT_SUBCOMMANDS.has(restLower[0])) continue;
    if (key === 'sed' && restLower[0] === '-n') continue;

    if (DESTRUCTIVE_COMMANDS.has(key)) {
      reason = reason || `deletes or terminates processes (${token})`;
      risk = 'destructive';
      sawConcreteRisk = true;
    } else if (NETWORK_COMMANDS.has(key)) {
      reason = reason || `accesses the network or installs software (${token})`;
      const cur = risk as ApprovalRisk;
      if (cur === 'write' || cur === 'unknown') risk = 'network';
      sawConcreteRisk = true;
    } else if (SYSTEM_COMMANDS.has(key)) {
      reason = reason || `modifies files or system state (${token})`;
      const cur = risk as ApprovalRisk;
      if (cur === 'write' || cur === 'unknown') risk = 'system';
      sawConcreteRisk = true;
    } else {
      reason = reason || `runs a non-read-only program (${token})`;
    }
  }
  // Redirection fallback (checked AFTER the segment loop so a destructive or
  // network command keeps its stronger risk classification): `2>&1` merges
  // stderr into stdout and `/dev/null` is a sink — neither writes a file, so
  // strip them before probing for file-writing redirections (`> f`, `>> f`).
  if (!reason) {
    const redirectProbe = cmd.replace(/2>&1/g, ' ').replace(/(>>?|2>|&>)\s*\/dev\/null\b/g, ' ');
    if (/(^|\s)(>>?|2>|&>)\s*\S/.test(redirectProbe)) {
      reason = 'writes or overwrites files via redirection';
      sawConcreteRisk = true;
    }
  }
  if (!reason) return { needsApproval: false, reason: '', risk: 'write' };
  // Purely-unknown commands (no write/network/system evidence): label them
  // 'unknown' instead of the misleading default 'write'.
  if (!sawConcreteRisk) risk = 'unknown';
  return { needsApproval: true, reason, risk };
}

// ── Per-user allow list ("always allow" prefixes) ──────────────────────────

const PERMISSIONS_FILE = path.join(DATA_DIR, 'config', 'permissions.json');
/** Allow-list file cache keyed by mtime so hot paths skip re-reading. */
let allowListCache: { mtimeMs: number; data: Record<string, string[]> } | null = null;

async function readAllowList(): Promise<Record<string, string[]>> {
  try {
    const stat = await fs.stat(PERMISSIONS_FILE);
    if (allowListCache && allowListCache.mtimeMs === stat.mtimeMs) return allowListCache.data;
    const data = JSON.parse(await fs.readFile(PERMISSIONS_FILE, 'utf-8'));
    const table = data && typeof data === 'object' ? data : {};
    allowListCache = { mtimeMs: stat.mtimeMs, data: table };
    return table;
  } catch {
    return {};
  }
}

/** True when the command's prefix was remembered as always-allowed for the user. */
export async function isCommandAllowed(userEmail: string | undefined, prefix: string): Promise<boolean> {
  if (!userEmail || !prefix) return false;
  const table = await readAllowList();
  const prefixes = table[userEmail];
  return Array.isArray(prefixes) && prefixes.includes(prefix);
}

/** Persist an "always allow" prefix rule for the user. */
export async function rememberAllowedCommand(userEmail: string | undefined, prefix: string): Promise<void> {
  if (!userEmail || !prefix) return;
  const table = await readAllowList();
  const prefixes = Array.isArray(table[userEmail]) ? table[userEmail] : [];
  if (!prefixes.includes(prefix)) prefixes.push(prefix);
  table[userEmail] = prefixes;
  await fs.mkdir(path.dirname(PERMISSIONS_FILE), { recursive: true });
  await fs.writeFile(PERMISSIONS_FILE, JSON.stringify(table, null, 2), 'utf-8');
  allowListCache = null;
}

