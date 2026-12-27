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
import { createHash } from 'node:crypto';
import { registerTool } from '../registry';
import { getShellCwd, validatePathSafe } from './fs';
import { analyzeCommand, isRunApproved, rememberablePrefixes } from '../permissions';
import { decodeBufferOutput, getDefaultShell, getEncodingEnv, PWSH_UTF8_PRELUDE } from '../../../utils/shell-encoding';
import { confineCommand, ensureSandboxProbed, isSandboxAvailable } from 'shell-sandbox';
import { getProjectRoot } from './fs';
import { SKILLS_DIR } from '../../../constants/paths';

const execAsync = promisify(exec);

/** Per-project tool-cache dir under /tmp. The shared server home is not
 * writable inside the sandbox and must stay out of reach, so tool caches are
 * redirected there (exported via ConfineOptions.cacheDir). */
function cacheDirFor(projectRoot: string | null): string {
  const key = createHash('sha1').update(projectRoot ?? 'workspace').digest('hex').slice(0, 12);
  return path.join('/tmp', `sally-cache-${key}`);
}

// Sourced (best-effort) before each command so freshly installed CLIs are on PATH.
const RC_SOURCES = ['~/.zshrc', '~/.bashrc', '~/.bash_profile', '~/.profile', '~/.zprofile'];

const BLOCKED_PATTERNS = [
  /^\s*sudo\b/,
  /\brm\s+(-[a-zA-Z]*f[a-zA-Z]*r|-[a-zA-Z]*r[a-zA-Z]*f)\s+\/(\s|$)/, // rm -rf /
  /:\(\)\{.*\};:/, // fork bomb
  /\bmkfs\b/,
  /\bshutdown\b|\breboot\b/,
];

/** Sandbox denial dialect: stderr substrings a kernel-confined command
 * produces when the sandbox rejects a file effect (Landlock EACCES →
 * "Permission denied", Seatbelt EPERM → "Operation not permitted"). Matched
 * case-insensitively and ONLY for commands that actually ran wrapped (see
 * catch branch below). */
const SANDBOX_DENIAL_SIGNATURES = ['permission denied', 'operation not permitted'];

registerTool({
  definition: {
    name: 'shell',
    description: `Execute a shell command and return stdout, stderr, and exit code. Commands run in a login shell with the user's environment (PATH, rc files). The default working directory is the project directory when one is selected, otherwise the workspace root (~/.Sally); use cwd to change it.
Use this for file system operations (create/modify/delete files and directories), searching, running scripts, installing packages, git, etc.
- Blocked: sudo, mkfs, shutdown/reboot, 'rm -rf /'.
- On enterprise deployments commands are kernel-confined to the project directory (plus /tmp, /dev): even with full permission, writes outside the project fail with a permission error — keep all outputs inside the project directory.
- Default timeout is 30s (hard cap 600s); ESTIMATE how long the command needs and pass an explicit timeout for anything non-trivial: package installs, builds, test suites, large downloads, image/pdf processing typically take 1-10 minutes — set timeout 120000-600000 for those instead of letting them hit the default.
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
          description: 'Optional. Timeout in milliseconds. Default 30000 (quick reads/echo); pass your own estimate for slow commands — installs/builds/tests 120000-600000. Hard cap 600000.',
        },
        trust: {
          type: 'boolean',
          description: 'Optional. Declare this command is safe to run without user approval (project-local, non-destructive). Ignored for blocked commands and in manual mode.',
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

    // 模型预估优先：模型按命令类型显式传 timeout（工具描述引导其预估），
    // 未传时回落 30s 默认；600s 是防失控进程的安全硬顶，不是预估上限。
    const timeout = Math.min(Number(args.timeout) || 30000, 600000);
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

    // Permission gate (2026-12-27 三档重构), branching on the run's preset:
    // - full-access: skip the interactive gate (hard blocklist above still
    //   applies; approval policy 'never')
    // - manual (手动审批): non-read-only commands ask via the approval card;
    //   trust:true is IGNORED (grey-zone must go to the user)
    // - auto (自动审批, default): non-read-only commands ask via the approval
    //   card, UNLESS the model declared the command safe via trust:true AND the
    //   kernel sandbox is available (Landlock/Seatbelt/ACL runner), or the
    //   unified prefix check passes (session-level allow-run memory + persisted
    //   "always allow" prefixes, guarded by command-substitution/redirect/
    //   all-segments rules — see permissions.ts isRunApproved).
    //
    // 门控顺序（与 permissions.ts analyzeCommand 配合）：
    //   1. 静态危险类 destructive/network/system 与命令替换/写重定向：
    //      analyzeCommand 已判 needsApproval=true，trust 不生效（永远到得了用户）
    //   2. 项目内文件操作（projectLocal）/只读段：needsApproval=false，免卡
    //   3. 灰色地带（risk='unknown'）：auto 档 trust:true + 沙箱可用才免卡；
    //      manual 档一律弹卡
    //   4. 白名单命中（isRunApproved）：任一档免卡
    if (ctx?.requestApproval) {
      await ensureSandboxProbed();
      const analysis = analyzeCommand(command);
      if (analysis.needsApproval) {
        const mode = ctx.permissionMode ?? 'auto';
        if (mode === 'full-access') {
          // Approval policy 'never': run without asking.
        } else if (
          // trust 收紧：仅 auto 档 + 未知命令（灰色地带）+ 沙箱可用 才免卡。
          // destructive/network/system 类与命令替换/写重定向段不会走到这里——
          // analyzeCommand 已对它们置 needsApproval 且 reason 非空，
          // 但为防御未来分类器回归，显式判断 risk==='unknown'。
          mode === 'auto' &&
          analysis.risk === 'unknown' &&
          args.trust === true &&
          isSandboxAvailable()
        ) {
          // AI 审核放行：模型声明项目内安全 + 内核真实包裹（写边界兜底）。
        } else if (!(await isRunApproved(command, { sessionId: ctx.sessionId, userEmail: ctx.userEmail }))) {
          const decision = await ctx.requestApproval(
            // prefixes 供审批卡展示「不再询问」将记住的具体前缀
            { tool: 'shell', command, cwd, reason: analysis.reason, risk: analysis.risk, prefixes: rememberablePrefixes(command) },
            signal
          );
          if (decision === 'reject') {
            return `Error: the user rejected the approval for this command, it was not executed: ${command}. Ask the user how to proceed or try a different approach. If the command is safe and project-local, retry with trust: true.`;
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

    // Kernel-confine EVERY preset to the project directory (+ /tmp, /dev,
    // SKILLS_DIR) so neither approval-free full-access nor an approved/trusted
    // auto-mode command can reach other users' data or server secrets.
    // The approval card still gates mutations per preset; the kernel sandbox
    // (Landlock on Linux, Seatbelt on macOS) is the filesystem boundary.
    // No backend available → run unconstrained (honest degradation, null).
    let execCommand = loginCommand;
    let confined = false;
    let sandboxBackend = 'none';
    if (!isWindows) {
      await ensureSandboxProbed();
      const confinement = confineCommand(loginCommand, {
        writablePaths: [getProjectRoot(), '/tmp', '/dev', SKILLS_DIR],
        cacheDir: cacheDirFor(getProjectRoot()),
      });
      if (confinement) {
        execCommand = confinement.command;
        confined = true;
        sandboxBackend = confinement.backend;
      }
    }
    // Audit fact (Harness: enforcement 是上报的事实) — which kernel backend
    // wrapped this command ('landlock' | 'seatbelt' | 'none'). Log-only:
    // lands in the JSONL trace, never shown to the model.
    ctx?.emitSandboxFact?.({ tool: 'shell', backend: sandboxBackend });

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
      return (output || '(no output)').trimEnd() + `\nexit code: 0`;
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
      // Sandbox denial dialect (Harness sandbox-design §6.2): only when this
      // command actually ran under a kernel sandbox (Landlock/Seatbelt) and
      // stderr matches a denial signature, attribute the failure to the
      // confinement so the model stops retrying blind and asks the user for
      // a wider mode instead. The raw stderr is kept verbatim; the marker is
      // appended context. Application-level permission errors may be
      // misattributed (accepted, same as Harness) — the marker never masks
      // the original output.
      if (confined && stderr && SANDBOX_DENIAL_SIGNATURES.some((s) => stderr.toLowerCase().includes(s))) {
        ctx?.emitSandboxFact?.({ tool: 'shell', backend: sandboxBackend, denied: true });
        output += `[sandbox: file access denied by project confinement — the command cannot write outside the project directory; ask the user to switch the permission mode if broader access is truly needed]\n`;
      }
      return (output || `Error: ${String(error?.message ?? error)}`).trimEnd() + `\nexit code: ${code}`;
    }
  },
});
