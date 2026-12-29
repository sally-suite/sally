/**
 * shell: execute a shell command and return stdout/stderr/exit code. This is
 * the universal executor — file writes/edits/deletes, search, package installs
 * all go through it. Commands default to the project directory when one is
 * selected for the run, otherwise the Sally workspace root; the
 * subprocess inherits the user's login environment so locally installed CLIs
 * are on PATH.
 * @module services/agent-loop/tools/shell
 */

import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { registerTool } from '../registry';
import { getShellCwd, validatePathSafe, getProjectRoot, getExtraWritableRoots, SALLY_ROOT } from './fs';
import { analyzeCommand, isRunApproved, rememberablePrefixes } from '../permissions';
import { decodeBufferOutput, getEncodingEnv, PWSH_UTF8_PRELUDE } from '../../../utils/shell-encoding';
import { confineCommand, ensureSandboxProbed, isSandboxAvailable, buildWin32AclSpawn, type Win32AclSpawn } from 'shell-sandbox';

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

/** Sandbox denial dialect: stderr substrings a kernel-confined command
 * produces when the sandbox rejects a file effect (Landlock EACCES →
 * "Permission denied", Seatbelt EPERM → "Operation not permitted", Windows
 * ACL → "Access is denied"). Matched case-insensitively and ONLY for
 * commands that actually ran wrapped (see catch branch below). */
const SANDBOX_DENIAL_SIGNATURES = ['permission denied', 'operation not permitted', 'access is denied'];

/** Output cap mirroring the Unix exec path's maxBuffer. */
const WIN32_MAX_OUTPUT = 10 * 1024 * 1024;

/** Echo the actual working directory at the top of every result so the model
 * can see the default cwd without probing — prevents defensive "cd" prefixes
 * (each call is a fresh shell, so cd would not persist anyway). */
function withCwdLine(cwd: string, output: string): string {
  return `cwd: ${cwd}\n${output}`;
}

/** Kill the runner's whole process tree — the runner dying alone would leave
 * the restricted powershell running. */
function killTree(pid: number | undefined): void {
  if (!pid) return;
  try {
    spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' });
  } catch {
    // best-effort
  }
}

/**
 * Run one command under the DSH ACL runner (Windows only): spawn the runner
 * (itself unrestricted) with piped stdio — it passes its stdio handles down
 * to the restricted powershell, so output flows straight back through our
 * pipes. Output formatting mirrors the Unix exec path exactly; runner-side
 * failures (`windows-acl-run:` + exit 127) are classified as sandbox
 * breakage and fail closed — the command never ran.
 */
async function runWin32Confined(
  s: Win32AclSpawn,
  timeout: number,
  signal: AbortSignal,
  emitFact?: (fact: { tool: string; backend: string; denied?: boolean }) => void,
): Promise<string> {
  return await new Promise<string>((resolve) => {
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let done = false;
    let timedOut = false;
    const child = spawn(s.execPath, s.args, {
      cwd: s.cwd,
      env: s.env,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    const finish = (fn: () => string) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      resolve(fn());
    };
    const kill = () => killTree(child.pid);
    const onAbort = () => kill();
    const timer = setTimeout(() => {
      timedOut = true;
      kill();
    }, timeout);
    timer.unref?.();
    signal.addEventListener('abort', onAbort, { once: true });
    child.stdout?.on('data', (c: Buffer) => {
      if (stdout.length < WIN32_MAX_OUTPUT) stdout.push(c);
    });
    child.stderr?.on('data', (c: Buffer) => {
      if (stderr.length < WIN32_MAX_OUTPUT) stderr.push(c);
    });
    child.on('error', (err: Error) => {
      finish(() => `Error: sandbox runner failed to start, command was not executed: ${err?.message ?? err}`);
    });
    child.on('close', (code) => {
      finish(() => {
        if (timedOut) return `Command timed out after ${timeout}ms.`;
        const stderrText = decodeBufferOutput(Buffer.concat(stderr)) || '';
        if (code === 127 && stderrText.includes('windows-acl-run:')) {
          return `Error: sandbox runner failed, the command was not executed: ${stderrText.trim()}`;
        }
        const stdoutText = decodeBufferOutput(Buffer.concat(stdout)) || '';
        let output = '';
        if (stdoutText.trim()) output += `stdout:\n${stdoutText.trimEnd()}\n`;
        if (stderrText.trim()) output += `stderr:\n${stderrText.trimEnd()}\n`;
        // Sandbox denial dialect: the command ran confined by definition on
        // this path — attribute access-denied failures to the fence.
        if (stderrText && SANDBOX_DENIAL_SIGNATURES.some((sig) => stderrText.toLowerCase().includes(sig))) {
          emitFact?.({ tool: 'shell', backend: 'windows-acl', denied: true });
          output += `[sandbox: file access denied by project confinement — the command cannot write outside the project directory]\n`;
        }
        return (output || '(no output)').trimEnd() + `\nexit code: ${code ?? 0}`;
      });
    });
  });
}

registerTool({
  definition: {
    name: 'shell',
    description: `Execute a shell command and return the working directory, stdout, stderr, and exit code. Commands run in a login shell with the user's environment (PATH, rc files). The working directory is always the project directory (the workspace root ~/.Sally only when no project is set) — do NOT prepend "cd" to reach it; pass the cwd parameter only when you need a different directory. Each call runs in a fresh shell, so cd does not persist between calls.
Use this for file system operations (create/modify/delete files and directories), searching, running scripts, installing packages, git, etc.
- Blocked: sudo, mkfs, shutdown/reboot, 'rm -rf /'.
- Default timeout is 30s (hard cap 600s); ESTIMATE how long the command needs and pass an explicit timeout for anything non-trivial: package installs, builds, test suites, large downloads, image/pdf processing typically take 1-10 minutes — set timeout 120000-600000 for those instead of letting them hit the default.
- On Windows commands run via Windows PowerShell (powershell.exe); on macOS/Linux via the user's default shell. On Windows PowerShell 5.1 use ';' instead of '&&' to chain commands.
- Approval depends on the session's permission mode. In manual mode anything not provably read-only asks the user. In auto mode, destructive, network/install, system-modifying commands, command substitution and file redirection always ask the user; other unlisted commands run in the project sandbox without a card — set trust: false on a specific command to hand it to the user for approval instead.`,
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
          description: 'Optional. In auto permission mode, set false to hand this command to the user for approval; omit it (or set true) to run sandboxed without an approval card. Ignored for blocked commands and in manual mode, where grey-zone commands always ask.',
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

    // Permission gate (2026-12-27 三档重构; 2026-12-28 修订灰色地带语义),
    // branching on the run's preset:
    // - full-access: skip the interactive gate (hard blocklist above still
    //   applies; approval policy 'never')
    // - manual (手动审批): non-read-only commands ask via the approval card;
    //   trust is IGNORED (grey-zone must go to the user)
    // - auto (自动审批, default): destructive/network/system, command
    //   substitution and write redirection always ask; grey-zone commands
    //   (unknown risk) run sandboxed WITHOUT a card unless the model flags
    //   them with trust:false (explicit ask-user) or the kernel sandbox is
    //   unavailable — see permissions.ts isRunApproved for the unified prefix
    //   check (session-level allow-run memory + persisted "always allow"
    //   prefixes, guarded by command-substitution/redirect/all-segments rules).
    //
    // 门控顺序（与 permissions.ts analyzeCommand 配合）：
    //   1. 静态危险类 destructive/network/system 与命令替换/写重定向：
    //      analyzeCommand 已判 needsApproval=true，trust 不生效（永远到得了用户）
    //   2. 项目内文件操作（projectLocal）/只读段：needsApproval=false，免卡
    //   3. 灰色地带（risk='unknown'）：auto 档默认免卡（沙箱兜底写边界），
    //      模型显式 trust:false 才弹卡；manual 档一律弹卡
    //   4. 白名单命中（isRunApproved）：任一档免卡
    if (ctx?.requestApproval) {
      await ensureSandboxProbed();
      const analysis = analyzeCommand(command);
      if (analysis.needsApproval) {
        const mode = ctx.permissionMode ?? 'auto';
        if (mode === 'full-access') {
          // Approval policy 'never': run without asking.
        } else if (
          // 自动审批：灰色地带命令默认沙箱内直接执行（内核包裹兜底写边界），
          // 模型显式 trust:false 才升级给用户审批（2026-12-28 修订）。
          // destructive/network/system 类与命令替换/写重定向段不会走到这里——
          // analyzeCommand 已对它们置 needsApproval 且 reason 非空；为防御
          // 分类器回归，显式判断 risk==='unknown'。无沙箱主机不适用（回到
          // 弹卡，不出现「无隔离又免审批」组合）。
          mode === 'auto' &&
          analysis.risk === 'unknown' &&
          args.trust !== false &&
          isSandboxAvailable()
        ) {
          // 免卡：模型未标记升级 + 内核真实包裹（写边界兜底）。
        } else if (!(await isRunApproved(command, { sessionId: ctx.sessionId, userEmail: ctx.userEmail }))) {
          const decision = await ctx.requestApproval(
            // prefixes 供审批卡展示「不再询问」将记住的具体前缀
            { tool: 'shell', command, cwd, reason: analysis.reason, risk: analysis.risk, prefixes: rememberablePrefixes(command) },
            signal
          );
          if (decision === 'reject') {
            return `Error: the user rejected the approval for this command, it was not executed: ${command}. Ask the user how to proceed or try a different approach.`;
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

    // Windows: kernel-confine via the DSH ACL runner — writes fenced to the
    // writable roots (project directory + ~/.Sally workspace + user-configured
    // extra dirs, the same union the JS-layer path fence enforces for file
    // tools) + private temp. Null (package missing, SHELL_WIN_ACL=off, no
    // existing root) → honest fallback to the plain path.
    const extraRoots = getExtraWritableRoots();
    const win32Confined = isWindows
      ? buildWin32AclSpawn({
          command: loginCommand,
          workspaces: [...new Set([getProjectRoot(), SALLY_ROOT, ...extraRoots])].filter(
            (p): p is string => Boolean(p),
          ),
          cwd,
          baseEnv: getEncodingEnv(),
        })
      : null;
    if (win32Confined) {
      ctx?.emitSandboxFact?.({ tool: 'shell', backend: 'windows-acl' });
      return withCwdLine(cwd, await runWin32Confined(win32Confined, timeout, signal, ctx?.emitSandboxFact));
    }

    // Kernel-confine Unix commands with the platform sandbox (Seatbelt on
    // macOS, Landlock on Linux when the helper ships). Desk is single-user on
    // the owner's machine, so the writable boundary is home-centric: user
    // caches/rc files live in $HOME and Homebrew owns /opt/homebrew and
    // /usr/local — everything else (system areas) stays read-only. The
    // approval card remains the mutation gate; no backend → run unconstrained
    // (honest degradation).
    let execCommand = loginCommand;
    let confined = false;
    let sandboxBackend = 'none';
    if (!isWindows) {
      await ensureSandboxProbed();
      const confinement = confineCommand(loginCommand, {
        writablePaths: [
          ...new Set([os.homedir(), '/tmp', '/opt/homebrew', '/usr/local', getProjectRoot(), ...extraRoots]),
        ].filter((p): p is string => Boolean(p)),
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
        shell: isWindows ? 'powershell.exe' : (process.env.SHELL || '/bin/zsh'),
        signal,
        encoding: 'buffer', // raw bytes; decode via decodeBufferOutput below
      });
      const stdout = decodeBufferOutput(result.stdout as unknown as Buffer) || '';
      const stderr = decodeBufferOutput(result.stderr as unknown as Buffer) || '';
      let output = '';
      if (stdout.trim()) output += `stdout:\n${stdout.trimEnd()}\n`;
      if (stderr.trim()) output += `stderr:\n${stderr.trimEnd()}\n`;
      return withCwdLine(cwd, (output || '(no output)').trimEnd() + `\nexit code: 0`);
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
      // command actually ran under a kernel sandbox and stderr matches a
      // denial signature, attribute the failure to the confinement. The raw
      // stderr is kept verbatim; the marker is appended context.
      if (confined && stderr && SANDBOX_DENIAL_SIGNATURES.some((s) => stderr.toLowerCase().includes(s))) {
        ctx?.emitSandboxFact?.({ tool: 'shell', backend: sandboxBackend, denied: true });
        output += `[sandbox: file access denied by confinement — the command cannot write outside its allowed directories]\n`;
      }
      return withCwdLine(cwd, (output || `Error: ${String(error?.message ?? error)}`).trimEnd() + `\nexit code: ${code}`);
    }
  },
});
