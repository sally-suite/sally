/**
 * shell: execute a shell command and return stdout/stderr/exit code. This is
 * the universal executor — file writes/edits/deletes, search, package installs
 * all go through it. Commands default to the project directory when one is
 * selected for the run, otherwise the Sally workspace root; the
 * subprocess inherits the user's login environment so locally installed CLIs
 * are on PATH.
 * @module services/agent-loop/tools/shell
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import path from 'path';
import { registerTool } from '../registry';
import { getShellCwd, validatePathSafe } from './fs';
import { analyzeCommand, isCommandAllowed, commandPrefix } from '../permissions';
import { decodeBufferOutput, getDefaultShell, getEncodingEnv, PWSH_UTF8_PRELUDE } from '../../../utils/shell-encoding';
import { isLandlockAvailable, wrapCommandWithLandlock } from './landlock';
import { getProjectRoot } from './fs';

const execAsync = promisify(exec);

// Sourced (best-effort) before each command so freshly installed CLIs are on PATH.
const RC_SOURCES = ['~/.zshrc', '~/.bashrc', '~/.bash_profile', '~/.profile', '~/.zprofile'];

const BLOCKED_PATTERNS = [
  /^\s*sudo\b/,
  /\brm\s+(-[a-zA-Z]*f[a-zA-Z]*r|-[a-zA-Z]*r[a-zA-Z]*f)\s+\/(\s|$)/, // rm -rf /
  /:\(\)\{.*\};:/, // fork bomb
  /\bmkfs\b/,
  /\bshutdown\b|\breboot\b/,
];

registerTool({
  definition: {
    name: 'shell',
    description: `Execute a shell command and return stdout, stderr, and exit code. Commands run in a login shell with the user's environment (PATH, rc files). The default working directory is the project directory when one is selected, otherwise the workspace root (~/.Sally); use cwd to change it.
Use this for file system operations (create/modify/delete files and directories), searching, running scripts, installing packages, git, etc.
- Blocked: sudo, mkfs, shutdown/reboot, 'rm -rf /'.
- Default timeout is 30s (max 120s); pass timeout for long-running commands.
- On Windows commands run via Windows PowerShell (powershell.exe); on macOS/Linux via the user's default shell. On Windows PowerShell 5.1 use ';' instead of '&&' to chain commands.
- Approval: commands that are not provably read-only ask the user for approval, unless you set trust: true. Set trust: true ONLY for commands that are safe and stay within the project directory (analysis, queries, project-local builds/scripts). NEVER set trust: true for destructive, network/install, or system-modifying commands — let the user approve those.`,
    parameters: {
      type: 'object',
      properties: {
        command: {
          type: 'string',
          description: 'The shell command to execute, e.g. "ls -la" or "echo hello > notes.txt".',
        },
        cwd: {
          type: 'string',
          description: 'Optional. Working directory for the command. A relative path is resolved against the default working directory; an absolute path (starting with "/" or a drive letter) is used as-is.',
        },
        timeout: {
          type: 'number',
          description: 'Optional. Timeout in milliseconds (default: 30000, max: 120000).',
        },
        trust: {
          type: 'boolean',
          description: 'Optional. Declare this command is safe to run without user approval (project-local, non-destructive). Ignored for blocked commands and in read-only mode.',
        },
      },
      required: ['command'],
    },
  },
  mode: 'server',
  execute: async (args, signal, ui, ctx) => {
    const command = String(args.command ?? '').trim();
    if (!command) return 'Error: command is required';
    for (const pattern of BLOCKED_PATTERNS) {
      if (pattern.test(command)) return `Blocked: command rejected by safety policy: ${command}`;
    }

    const timeout = Math.min(Number(args.timeout) || 30000, 120000);
    let cwd = getShellCwd();
    if (args.cwd) {
      const raw = String(args.cwd);
      try {
        cwd = validatePathSafe(path.isAbsolute(raw) ? raw : path.join(cwd, raw));
      } catch {
        return 'Error: cwd must stay within the workspace root or the project directory';
      }
    }
    try {
      const cwdStat = await fs.stat(cwd);
      if (!cwdStat.isDirectory()) return `Error: cwd "${cwd}" is not a directory`;
    } catch {
      return `Error: cwd "${cwd}" does not exist`;
    }

    // Permission gate (Harness permission-presets semantics), branching on
    // the run's preset:
    // - full-access: skip the interactive gate (hard blocklist above still
    //   applies; approval policy 'never')
    // - read-only: mutating commands are rejected outright, no card ('never'
    //   ask, sandbox denies writes)
    // - workspace-write (default): non-read-only commands ask via the
    //   approval card, unless the model declared the command safe via
    //   trust: true, or an "always allow" prefix rule was remembered.
    //   'allow-run' decisions append a hint to the tool result so the model
    //   sets trust: true on subsequent commands of the same kind.
    let runHint = '';
    if (ctx?.requestApproval) {
      const analysis = analyzeCommand(command);
      if (analysis.needsApproval) {
        const mode = ctx.permissionMode ?? 'workspace-write';
        if (mode === 'full-access') {
          // Approval policy 'never': run without asking.
        } else if (mode === 'read-only') {
          return `Error: the current session is in read-only mode, this command was not executed: ${command}. The command ${analysis.reason}; ask the user to switch the permission mode if it is needed.`;
        } else if (args.trust === true && isLandlockAvailable()) {
          // Model declared the command project-local; honor that only when the
          // kernel actually confines it, so trust cannot skip consent on an
          // unsandboxed host.
        } else if (!(await isCommandAllowed(ctx.userEmail, commandPrefix(command)))) {
          const decision = await ctx.requestApproval(
            { tool: 'shell', command, cwd, reason: analysis.reason, risk: analysis.risk },
            signal
          );
          if (decision === 'reject') {
            return `Error: the user rejected the approval for this command, it was not executed: ${command}. Ask the user how to proceed or try a different approach. If the command is safe and project-local, retry with trust: true.`;
          }
          if (decision === 'allow-run') {
            const approvedPrefix = commandPrefix(command);
            runHint = `\n[hint] The user approved the command prefix "${approvedPrefix}" for the rest of this task. Pass trust: true ONLY for subsequent commands starting with "${approvedPrefix}". All other non-read-only commands still require user approval — omit trust for them.`;
          }
        }
      }
    }

    // Windows runs via PowerShell (PS cmdlets and cmd-style aliases both
    // work there); Unix sources rc files so freshly installed CLIs are on
    // PATH, then execs.
    const isWindows = process.platform === 'win32';
    // Windows mojibake fix (same treatment as routes/cli.ts):
    // 1. PWSH_UTF8_PRELUDE forces [Console]::OutputEncoding / $OutputEncoding
    //    to UTF-8 so PowerShell 5.1/pwsh decode native-program output as
    //    UTF-8 instead of the system OEM code page (cp936).
    // 2. getEncodingEnv() injects PYTHONUTF8/LANG/LC_ALL (and merges the
    //    registry PATH) so subprocesses are encouraged to emit UTF-8.
    // 3. exec runs with encoding:'buffer' and the output is decoded with
    //    decodeBufferOutput(): strict UTF-8 first, falling back to the
    //    detected OEM code page for legacy GBK tools.
    // Non-Windows: none of this applies (env stays process.env, output is
    // plain UTF-8) — macOS/Linux behavior is unchanged.
    const loginCommand = isWindows
      ? PWSH_UTF8_PRELUDE + command
      : // Source rc files so freshly installed CLIs are on PATH, then exec.
      `${[...RC_SOURCES].filter(Boolean).map((f) => `[ -f ${f} ] && . ${f} 2>/dev/null;`).join(' ')} ${command}`;

    // Kernel-confine EVERY preset to the project directory (+ /tmp, /dev) so
    // neither approval-free full-access nor an approved/trusted workspace-write
    // command can reach other users' data or server secrets. The approval card
    // still gates mutations per preset; Landlock is the filesystem boundary.
    let execCommand = loginCommand;
    if (!isWindows && isLandlockAvailable()) {
      execCommand = wrapCommandWithLandlock(loginCommand, getProjectRoot());
    }

    try {
      const result = await execAsync(execCommand, {
        cwd,
        timeout,
        maxBuffer: 10 * 1024 * 1024,
        env: isWindows ? getEncodingEnv() : process.env,
        shell: isWindows ? 'powershell.exe' : getDefaultShell(),
        signal,
        encoding: 'buffer', // raw bytes; decode via decodeBufferOutput below
      });
      const stdout = decodeBufferOutput(result.stdout as unknown as Buffer) || '';
      const stderr = decodeBufferOutput(result.stderr as unknown as Buffer) || '';
      let output = '';
      if (stdout.trim()) output += `stdout:\n${stdout.trimEnd()}\n`;
      if (stderr.trim()) output += `stderr:\n${stderr.trimEnd()}\n`;
      return (output || '(no output)').trimEnd() + `\nexit code: 0` + runHint;
    } catch (error: any) {
      if (error?.killed || error?.signal === 'SIGTERM') {
        return `Command timed out after ${timeout}ms.`;
      }
      const safeDecode = (v: any) =>
        Buffer.isBuffer(v) ? decodeBufferOutput(v) : String(v || '');
      const stdout = safeDecode(error?.stdout);
      const stderr = safeDecode(error?.stderr);
      const code = error?.code ?? 1;
      let output = '';
      if (stdout.trim()) output += `stdout:\n${stdout.trimEnd()}\n`;
      if (stderr.trim()) output += `stderr:\n${stderr.trimEnd()}\n`;
      return (output || `Error: ${String(error?.message ?? error)}`).trimEnd() + `\nexit code: ${code}` + runHint;
    }
  },
});
