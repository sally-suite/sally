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
import { SALLY_ROOT } from './tools/fs';

/** User decision on one approval request. 'allow-run' grants session-wide
 * approval-free execution for the remainder of the current session
 * (in-memory, cleared on server restart — see rememberRunApproval). */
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
  /** 本命令经豁免筛选后可被「不再询问」记住的二元前缀（供审批卡展示
   * 将要写入记忆/白名单的具体操作；空数组 = 豁免命令，记不住任何前缀）。 */
  prefixes?: string[];
  /** Embedded browser: short action summary (shown instead of shell command). */
  browserAction?: string;
  /** Embedded browser: current or target page URL. */
  browserUrl?: string;
  /** Embedded browser: user must type this themselves; the action is not executed. */
  browserSensitive?: boolean;
}

const browserSessionRunApproved = new Set<string>();

/** Session-wide skip for browser interaction/navigate approval cards. */
export function rememberBrowserRunApproval(sessionId: string | undefined): void {
  if (!sessionId) return;
  browserSessionRunApproved.add(sessionId);
}

export function isBrowserRunApproved(sessionId: string | undefined): boolean {
  return Boolean(sessionId && browserSessionRunApproved.has(sessionId));
}

/** Result of classifying one command string. */
export interface CommandAnalysis {
  needsApproval: boolean;
  reason: string;
  risk: ApprovalRisk;
  /** 命令仅含项目内文件操作（mkdir/touch/cp/mv/ln 等，无危险/网络/系统类段）。
   * 手动与自动两档均免卡，供审批门与审计展示区分「项目内写」与「系统级」。 */
  projectLocal?: boolean;
}

/** Set SHELL_APPROVAL=off to disable the interactive gate (requests auto-reject). */
export function isApprovalDisabled(): boolean {
  return process.env.SHELL_APPROVAL === 'off';
}

/** A permission preset as sent by the client with each run.
 * 三档（2026-12-27 重构）：manual=手动审批 / auto=自动审批(默认) /
 * full-access=完全访问。 */
export type ClientPermissionMode = 'manual' | 'auto' | 'full-access';

/**
 * Resolve the effective permission preset for a run (desk edition).
 * 档位归一化（2026-12-27 三档重构）：
 * - 未传 → 'auto'（新默认，自动审批）；
 * - 'full-access' 且 SHELL_ALLOW_FULL_ACCESS!=='true' → 降级 'manual'。
 */
export function resolvePermissionMode(mode?: ClientPermissionMode): ClientPermissionMode {
  if (mode === 'full-access' && process.env.SHELL_ALLOW_FULL_ACCESS !== 'true') {
    return 'manual';
  }
  return mode ?? 'auto';
}

/**
 * 提取单个执行段的二元前缀：段内前两个有效 token（basename 归一化），
 * 跳过 FOO=bar 环境赋值与 cd/export/source/. 无效段。token 过滤正则天然把
 * 中文文件名、引号路径、`2>&1` 排除在前缀之外——文件名和参数随便换，前缀不变。
 * 无可执行内容时返回 null。
 */
function segmentPrefix(segment: string): string | null {
  const tokens = segment
    .split(/\s+/)
    .filter((t) => /^[A-Za-z0-9_./@+-]+$/.test(t) && !/^[A-Za-z_][A-Za-z0-9_]*=/.test(t));
  if (tokens.length === 0) return null;
  const first = path.basename(tokens[0]).toLowerCase();
  if (first === 'cd' || first === 'export' || first === 'source' || first === '.') return null;
  return tokens.slice(0, 2).map((t) => path.basename(t)).join(' ');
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
  'uname', 'hostname', 'printenv', 'diff', 'sort', 'uniq', 'cut',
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

/** 已知 CLI 的只读子命令：`officecli view` 等据此免审批。数据驱动，
 * 新工具接入只加一行。定位是高频已知工具的快车道，不是全集——误判代价
 * 不对称（表外多只读命令只是多弹一次卡，表内错放写命令是未经审批直接执行），
 * 宁缺勿滥。 */
const SAFE_TOOL_SUBCOMMANDS: Record<string, Set<string>> = {
  officecli: new Set([
    'view', 'get', 'query', 'validate', 'help', 'dump', 'raw',
    'get-marks', 'plugins', 'load_skill',
  ]),
};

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
  'chmod', 'chown', 'chgrp', 'launchctl', 'systemctl', 'service',
  'defaults', 'csrutil', 'xattr', 'diskutil', 'hdiutil',
  // PowerShell/cmd equivalents
  'set-content', 'add-content', 'out-file', 'clear-content',
  'rename-item', 'ren',
  'set-itemproperty', 'clear-item', 'stop-process', 'stop-service', 'restart-service',
]);

/** 项目内文件操作：写边界由内核沙箱（Landlock/Seatbelt/Windows ACL）兜底，
 * 手动/自动两档均免卡（用户评审决定：两档差异收敛在灰色地带由谁审）。
 * 从原 SYSTEM_COMMANDS 移出：mkdir/touch/cp/mv/ln（及 PowerShell 对应项）。 */
const PROJECT_FILE_OPS = new Set([
  'mkdir', 'touch', 'cp', 'mv', 'ln',
  // PowerShell/cmd equivalents
  'new-item', 'ni', 'copy-item', 'cpi', 'copy', 'move-item', 'mi', 'move',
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
 * 单段只读分类器：analyzeCommand、会话记忆（isRunApproved）、持久白名单
 * 校验共用同一判定逻辑。key 为段首 token（basename、小写），restLower 为
 * 其余 token 的小写形式。规则：
 * - cd/export/source/. 与 SAFE_COMMANDS 命中 → 只读；
 * - git 只读子命令、`sed -n` → 只读；
 * - SAFE_TOOL_SUBCOMMANDS 表（如 `officecli view`）→ 只读；
 * - 任意工具首个参数为 `--version` / `--help` → 只读（不收 `-v`/`-h` 等
 *   短 flag：语义跨工具不可靠，如 `cp -v` 是复制）。
 */
function isReadOnlySegment(key: string, restLower: string[]): boolean {
  if (key === 'cd' || key === 'export' || key === 'source' || key === '.') return true;
  if (SAFE_COMMANDS.has(key)) return true;
  if (key === 'git' && restLower.length > 0 && SAFE_GIT_SUBCOMMANDS.has(restLower[0])) return true;
  if (key === 'sed' && restLower[0] === '-n') return true;
  const safeSubcommands = SAFE_TOOL_SUBCOMMANDS[key];
  if (safeSubcommands && restLower.length > 0 && safeSubcommands.has(restLower[0])) return true;
  if (restLower.length > 0 && (restLower[0] === '--version' || restLower[0] === '--help')) return true;
  return false;
}

/** 命令是否含写文件重定向：先剥 `2>&1`（合并流）与 `>/dev/null`（丢弃），
 * 再探测 `> f` / `>> f` / `2> f` / `&> f`。 */
function hasWriteRedirect(command: string): boolean {
  const redirectProbe = command.replace(/2>&1/g, ' ').replace(/(>>?|2>|&>)\s*\/dev\/null\b/g, ' ');
  return /(^|\s)(>>?|2>|&>)\s*\S/.test(redirectProbe);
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
  // 仅含项目内文件操作（无危险/网络/系统类段）时置 true：手动/自动两档免卡。
  let sawProjectFileOp = false;
  for (const segment of splitSegments(cmd)) {
    const { token, rest } = firstToken(segment);
    if (!token) continue;
    // Windows shells (cmd / PowerShell) are case-insensitive; normalize so
    // `Get-ChildItem` and `get-childitem` classify identically.
    const key = token.toLowerCase();
    const restLower = rest.map((t) => t.toLowerCase());
    if (isReadOnlySegment(key, restLower)) continue;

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
    } else if (PROJECT_FILE_OPS.has(key)) {
      // 项目内文件操作：写边界由内核沙箱兜底，不弹卡。但若同时夹带其它
      // 危险段，reason 已被危险段置位，projectLocal 不会成立。
      sawProjectFileOp = true;
    } else {
      reason = reason || `runs a non-read-only program (${token})`;
    }
  }
  // Redirection fallback (checked AFTER the segment loop so a destructive or
  // network command keeps its stronger risk classification): `2>&1` merges
  // stderr into stdout and `/dev/null` is a sink — neither writes a file.
  if (!reason && hasWriteRedirect(cmd)) {
    reason = 'writes or overwrites files via redirection';
    sawConcreteRisk = true;
  }
  if (!reason) {
    // 纯只读段 / 项目内文件操作：免卡。projectLocal 标记供审批门区分展示。
    return { needsApproval: false, reason: '', risk: 'write', projectLocal: sawProjectFileOp || undefined };
  }
  // Purely-unknown commands (no write/network/system evidence): label them
  // 'unknown' instead of the misleading default 'write'.
  if (!sawConcreteRisk) risk = 'unknown';
  return { needsApproval: true, reason, risk };
}

// ── Per-user allow list ("always allow" prefixes) ──────────────────────────

const PERMISSIONS_FILE = path.join(SALLY_ROOT, 'config', 'permissions.json');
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

// ── allow-run 会话记忆（会话级，内存态，重启即清） ─────────────────────────

/** 包装器 token：批准 `bash -c` 等于放行后续任意载荷，这类段的前缀
 * 不可记忆（豁免同时作用于会话记忆与持久白名单两个入口）。 */
const WRAPPER_TOKENS = new Set([
  'bash', 'sh', 'zsh', 'fish', 'dash', 'ksh', 'csh', 'tcsh', 'env',
  'nohup', 'xargs', 'timeout', 'eval', 'exec', 'watch', 'sudo', 'strace', 'nice',
  // Windows shells：参数即代码/载荷，同 Unix shell 一律豁免（desk 端
  // Windows 用 powershell.exe 执行命令，`powershell -Command` 记入白名单
  // 等于放行任意代码，故必须豁免）
  'cmd', 'cmd.exe', 'powershell', 'powershell.exe', 'pwsh', 'pwsh.exe',
]);

/** 内联代码 flag：第二 token 命中时参数即代码（`python -c "…"`），这类段
 * 的前缀不可记忆——记下 `python -c` 等于放行任意内联代码。 */
const INLINE_CODE_FLAGS = new Set(['-c', '-e', '--eval', '--execute', '-ic', '/c']);

/**
 * 提取命令中可被记忆的前缀集合，allow-run（会话记忆）与 allow-always
 * （持久白名单）两个记忆入口共用：
 * - 只提取非只读段的前缀（只读段无需记忆）；
 * - 段首 token 属于 WRAPPER_TOKENS 的段豁免；
 * - 第二 token 属于 INLINE_CODE_FLAGS 的段豁免。
 * 全部段被豁免/只读时返回空数组——此时点击「不再询问」不记忆任何前缀，
 * 该类命令每次照常弹卡。
 */
export function rememberablePrefixes(command: string): string[] {
  const prefixes: string[] = [];
  for (const segment of splitSegments(String(command ?? ''))) {
    const { token, rest } = firstToken(segment);
    if (!token) continue;
    const key = token.toLowerCase();
    const restLower = rest.map((t) => t.toLowerCase());
    if (isReadOnlySegment(key, restLower)) continue;
    if (WRAPPER_TOKENS.has(key)) continue;
    if (restLower.length > 0 && INLINE_CODE_FLAGS.has(restLower[0])) continue;
    const prefix = segmentPrefix(segment);
    if (prefix && !prefixes.includes(prefix)) prefixes.push(prefix);
  }
  return prefixes;
}

/** 会话级完全放行哨兵：点过「本会话内不再询问」后，该会话所有命令免审批
 * （等同本会话 full-access：命令替换、写重定向、前缀匹配守卫全部跳过，
 * 硬黑名单仍在 shell.ts 最外层兜底）。 */
const SESSION_FULL_ACCESS = '*';

/** 会话级 allow-run 记忆：sessionId → 哨兵集合。内存态，服务重启即清，
 * 不做持久化（贴合「本会话内」语义）。同一会话跨轮次/run 生效。 */
const runApprovals = new Map<string, Set<string>>();

/** 会话记忆上限：超过后淘汰最早写入的会话（Map 保留插入序），防长驻
 * 服务随会话数无限增长。每条记忆很小，此值下内存占用可忽略。 */
const MAX_SESSION_MEMORIES = 1000;

/** 「本会话内不再询问」：该会话后续所有命令免审批（会话级完全放行）。 */
export function rememberRunApproval(sessionId: string | undefined): void {
  if (!sessionId) return;
  if (!runApprovals.has(sessionId) && runApprovals.size >= MAX_SESSION_MEMORIES) {
    const oldest = runApprovals.keys().next().value;
    if (oldest !== undefined) runApprovals.delete(oldest);
  }
  let approved = runApprovals.get(sessionId);
  if (!approved) {
    approved = new Set();
    runApprovals.set(sessionId, approved);
  }
  approved.add(SESSION_FULL_ACCESS);
}

/**
 * 统一前缀放行检查（shell 审批门调用）：会话记忆与持久白名单共用同一套
 * 守卫。免卡条件（全部满足）：
 * 1. 命令不含命令替换（`$()` / 反引号）；
 * 2. 命令不含写文件重定向（防借只读前缀夹带写文件）；
 * 3. 每个非只读段的二元前缀都在会话记忆或持久白名单中（全段覆盖，防
 *    复合命令夹带未批准段——修复旧实现只查首段的洞）。
 * 豁免前缀（包装器/内联代码）永远进不了记忆，这类命令每次照常弹卡，
 * 匹配侧无需重复设防。
 */
export async function isRunApproved(
  command: string,
  ctx: { sessionId?: string; userEmail?: string }
): Promise<boolean> {
  const cmd = String(command ?? '');
  // 会话级完全放行：点过「本会话内不再询问」后跳过一切守卫（硬黑名单除外）
  if (ctx.sessionId && runApprovals.get(ctx.sessionId)?.has(SESSION_FULL_ACCESS)) return true;
  if (/\$\(|`/.test(cmd)) return false;
  if (hasWriteRedirect(cmd)) return false;
  const sessionPrefixes = ctx.sessionId ? runApprovals.get(ctx.sessionId) : undefined;
  const userPrefixes = ctx.userEmail ? (await readAllowList())[ctx.userEmail] : undefined;
  for (const segment of splitSegments(cmd)) {
    const { token, rest } = firstToken(segment);
    if (!token) continue;
    const key = token.toLowerCase();
    const restLower = rest.map((t) => t.toLowerCase());
    if (isReadOnlySegment(key, restLower)) continue; // 只读段不消耗记忆
    const prefix = segmentPrefix(segment);
    if (!prefix) return false; // 无法提取前缀的非只读段：不放行，照常弹卡
    if (sessionPrefixes?.has(prefix)) continue;
    if (Array.isArray(userPrefixes) && userPrefixes.includes(prefix)) continue;
    return false;
  }
  return true;
}

