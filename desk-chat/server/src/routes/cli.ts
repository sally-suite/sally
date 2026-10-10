import { FastifyInstance } from 'fastify';
import { exec, execFile, spawn } from 'child_process';
import { accessSync, constants, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { delimiter, join } from 'path';
import { promisify } from 'util';
import * as iconv from 'iconv-lite';
import {
  createStreamOutputDecoder,
  decodeBufferOutput,
  detectWindowsConsoleEncoding,
  getEncodingEnv,
  PWSH_UTF8_PRELUDE,
  quoteShellArg,
} from '../utils/shell-encoding';

const execAsync = promisify(exec);
const execFileAsync = promisify(execFile);
const systemNodeCandidates =
  process.platform === 'win32'
    ? [
        'C:\\Program Files\\nodejs\\node.exe',
        'C:\\Program Files (x86)\\nodejs\\node.exe',
      ]
    : ['/opt/homebrew/bin/node', '/usr/local/bin/node', '/usr/bin/node'];

const dangerousPatterns = [
  /rm\s+-rf/,
  /sudo/,
  />\s*\/dev\/(?!null)/,
  /mkfs/,
  /dd\s+if=/,
  /:(){ :\|:& };:/,
];

function isDangerousCommand(command: string): boolean {
  for (const pattern of dangerousPatterns) {
    if (pattern.test(command)) {
      return true;
    }
  }
  return false;
}

function normalizeExecutablePath(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

function isExecutable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function resolveSystemNode(): string | null {
  const currentNode = normalizeExecutablePath(process.execPath);
  const pathCandidates = (process.env.PATH || '')
    .split(delimiter)
    .filter(Boolean)
    .map((dir) => join(dir, process.platform === 'win32' ? 'node.exe' : 'node'));

  const seen = new Set<string>();
  for (const candidate of [...pathCandidates, ...systemNodeCandidates]) {
    const normalized = normalizeExecutablePath(candidate);
    if (seen.has(normalized)) continue;
    seen.add(normalized);

    if (normalized !== currentNode && isExecutable(candidate)) {
      return candidate;
    }
  }

  return null;
}

function resolveNodeCommand(): string {
  return resolveSystemNode() || process.execPath;
}

function resolveCommandForExec(command: string): string {
  const trimmedCommand = command.trim();
  if (!/^node\b/.test(trimmedCommand)) {
    return command;
  }

  const leadingWhitespace = command.match(/^\s*/)?.[0] || '';
  return `${leadingWhitespace}${quoteShellArg(resolveNodeCommand())}${trimmedCommand.slice('node'.length)}`;
}

/**
 * Shell rc source snippet used to load the user's PATH from common
 * shell configuration files. This ensures that CLI tools installed by
 * scripts like `curl | bash` (which add entries to ~/.zshrc, ~/.bashrc,
 * etc.) are immediately available without restarting the application.
 *
 * Each source is guarded by a file-existence check and stderr is
 * redirected to /dev/null to suppress warnings/noise.
 */
const RC_SOURCE_SNIPPET =
  '[ -f ~/.zshrc ] && . ~/.zshrc 2>/dev/null; ' +
  '[ -f ~/.bashrc ] && . ~/.bashrc 2>/dev/null; ' +
  '[ -f ~/.bash_profile ] && . ~/.bash_profile 2>/dev/null; ' +
  '[ -f ~/.profile ] && . ~/.profile 2>/dev/null; ' +
  '[ -f ~/.zprofile ] && . ~/.zprofile 2>/dev/null; ';

/**
 * Build a shell invocation that sources user shell rc files before running
 * the command. This ensures the subprocess inherits the user's full PATH
 * (including directories like ~/.local/bin that CLI installers add to rc files).
 *
 * Returns null for node commands (already resolved via resolveSystemNode) and
 * Windows (PATH is handled via registry query in getEncodingEnv).
 */
function buildShellInvocation(command: string): { cmd: string; args: string[] } | null {
  const trimmedCommand = command.trim();
  // Node commands are already resolved to an explicit binary path — no PATH needed.
  if (/^node\b/.test(trimmedCommand)) return null;
  // Windows uses a different mechanism (registry PATH merge in getEncodingEnv).
  if (process.platform === 'win32') return null;

  const shell = process.env.SHELL || '/bin/zsh';
  // Use `exec` to replace the shell process with the target command,
  // avoiding an extra layer of process nesting.
  const wrapper = `${RC_SOURCE_SNIPPET}exec ${command}`;
  return { cmd: shell, args: ['-c', wrapper] };
}

let cachedChcpCommand: string | null | undefined;

/**
 * Locate chcp.com / chcp.exe by absolute path in System32.
 *
 * Uses an absolute path so execution never depends on the subprocess
 * inheriting a complete PATH (an Electron desktop app launched by
 * double-click may omit System32).
 *
 * Returns null when the host has no chcp at all (stripped-down Windows /
 * Nano Server), in which case the caller skips the UTF-8 code-page prefix
 * and relies on env vars plus the ANSI decode fallback instead. The result
 * is cached for the process lifetime.
 */
function resolveChcpCommand(): string | null {
  if (cachedChcpCommand !== undefined) {
    return cachedChcpCommand;
  }
  cachedChcpCommand = null;
  if (process.platform === 'win32') {
    const systemRoot = process.env.SystemRoot || 'C:\\Windows';
    const system32 = join(systemRoot, 'System32');
    for (const name of ['chcp.com', 'chcp.exe']) {
      const candidate = join(system32, name);
      if (isExecutable(candidate)) {
        cachedChcpCommand = quoteShellArg(candidate);
        break;
      }
    }
  }
  return cachedChcpCommand;
}

/**
 * On Windows, prepend a `chcp 65001` command so that shell-built-in commands
 * (cmd.exe) use UTF-8 instead of the system default GBK/CP936.
 * `> nul` suppresses the "Active code page: 65001" banner.
 *
 * Graceful degradation:
 * - chcp missing  → prefix is skipped, the original command runs as-is.
 * - chcp present  → invoked by absolute path (no PATH dependency).
 * - chcp fails    → `&` (not `&&`) ensures the original command still runs.
 */
function prependWindowsUtf8(command: string): string {
  if (process.platform !== 'win32') {
    return command;
  }
  // Only prepend for shell-mode commands (non-node direct spawn).
  if (/^node\b/.test(command.trim())) {
    return command;
  }

  const chcp = resolveChcpCommand();
  if (!chcp) {
    // No chcp available on this system — run the command directly. UTF-8
    // is still encouraged via PYTHONUTF8/LANG env vars, and output decoding
    // falls back to the ANSI code page automatically.
    return command;
  }

  // Absolute path + `&` so a chcp failure never blocks the real command.
  return `${chcp} 65001 > nul & ${command}`;
}

/**
 * Locate PowerShell 7+ (pwsh.exe), if installed.
 *
 * PowerShell 7+ defaults its console input/output encoding to UTF-8 on
 * Windows (unlike Windows PowerShell 5.1 / cmd.exe, which default to the
 * system ANSI/OEM code page). When available, routing shell-mode commands
 * through pwsh avoids the whole chcp/code-page dance entirely and is the
 * more modern, robust option.
 *
 * Caveat: pwsh parses `-Command` as PowerShell syntax, not cmd.exe syntax.
 * Commands like running node/npm/python/git work identically either way,
 * and PowerShell 7+ also understands `&&` / `||` chaining — but cmd-only
 * syntax (`%VAR%`, `set X=1`, `dir /b`) behaves differently under pwsh.
 * Flip PREFER_POWERSHELL_ON_WINDOWS to false to always use cmd.exe + chcp instead.
 */
let cachedPwshCommand: string | null | undefined;

function resolvePwshCommand(): string | null {
  if (cachedPwshCommand !== undefined) return cachedPwshCommand;
  cachedPwshCommand = null;
  if (process.platform === 'win32') {
    const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
    const candidates = [
      join(programFiles, 'PowerShell', '7', 'pwsh.exe'),
      join(programFiles, 'PowerShell', '7-preview', 'pwsh.exe'),
      ...(process.env.PATH || '')
        .split(delimiter)
        .filter(Boolean)
        .map((dir) => join(dir, 'pwsh.exe')),
    ];
    for (const candidate of candidates) {
      if (isExecutable(candidate)) {
        cachedPwshCommand = candidate;
        break;
      }
    }
  }
  return cachedPwshCommand;
}

/**
 * Locate the built-in Windows PowerShell 5.1 (powershell.exe), if present.
 *
 * This is separate from pwsh (PowerShell 7+) which is only installed when the
 * user opts in. Many machines only ship 5.1, so without this fallback every
 * shell-mode command would silently route through cmd.exe — which is why
 * "using PowerShell" previously still ended up on cmd.
 */
let cachedWindowsPowerShellCommand: string | null | undefined;

function resolveWindowsPowerShellCommand(): string | null {
  if (cachedWindowsPowerShellCommand !== undefined) {
    return cachedWindowsPowerShellCommand;
  }
  cachedWindowsPowerShellCommand = null;
  if (process.platform === 'win32') {
    const systemRoot = process.env.SystemRoot || 'C:\\Windows';
    const candidates = [
      join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ...(process.env.PATH || '')
        .split(delimiter)
        .filter(Boolean)
        .map((dir) => join(dir, 'powershell.exe')),
    ];
    for (const candidate of candidates) {
      if (isExecutable(candidate)) {
        cachedWindowsPowerShellCommand = candidate;
        break;
      }
    }
  }
  return cachedWindowsPowerShellCommand;
}

/**
 * When true, Windows `auto` prefers PowerShell (Windows PowerShell 5.1 first,
 * then pwsh 7+) over cmd.exe. Set to false to always use cmd.exe + chcp.
 */
const PREFER_POWERSHELL_ON_WINDOWS = true;

/**
 * Shell kind the model may request via the `shell` tool parameter.
 * `auto` keeps the current platform-aware default behavior.
 */
type ShellKind = 'auto' | 'cmd' | 'powershell' | 'pwsh' | 'bash' | 'zsh';
const SHELL_KINDS: ShellKind[] = ['auto', 'cmd', 'powershell', 'pwsh', 'bash', 'zsh'];

function isValidShellKind(value: unknown): value is ShellKind {
  return typeof value === 'string' && (SHELL_KINDS as string[]).includes(value);
}

/**
 * cmd.exe has a hard 8191-character command-line limit. When a command is
 * routed through `cmd /c`, the user command + `chcp 65001` prefix + shell
 * quoting must all fit in that budget — commands near/over it fail with
 * "the command line is too long". Commands longer than this threshold are
 * written to a temporary script file and the (short) script path is executed
 * instead. Kept conservative and also keeps PowerShell/POSIX well under their
 * own argv limits.
 */
const MAX_INLINE_COMMAND_LENGTH = 4000;

const CMD_EXE =
  process.platform === 'win32'
    ? process.env.ComSpec ||
      join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'cmd.exe')
    : 'cmd';

/** A resolved child-process invocation (either argv-based or shell-string). */
interface ShellInvocation {
  cmd: string;
  args: string[];
  useShell: boolean;
  cleanup?: () => void;
}

function writeTempScriptDir(ext: string, content: Buffer | string): string {
  const dir = mkdtempSync(join(tmpdir(), 'sally-cli-'));
  writeFileSync(join(dir, `script${ext}`), content);
  return dir;
}

/** Execute via a cmd.exe batch file (avoids the 8191-char inline limit). */
function buildCmdInvocation(command: string): ShellInvocation {
  if (command.length <= MAX_INLINE_COMMAND_LENGTH) {
    return { cmd: prependWindowsUtf8(command), args: [], useShell: true };
  }
  // cmd.exe parses batch files using its current code page, so write the
  // script in the system OEM code page (no reliance on chcp/UTF-8). Output
  // decoding still handles UTF-8-first then OEM via the stream decoder.
  const dir = writeTempScriptDir(
    '.cmd',
    iconv.encode('@echo off\r\n' + command, detectWindowsConsoleEncoding()),
  );
  return {
    cmd: CMD_EXE,
    args: ['/d', '/c', join(dir, 'script.cmd')],
    useShell: false,
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

/**
 * Execute via Windows PowerShell. `forcePwsh7` pins to PowerShell 7+;
 * otherwise falls back to the built-in Windows PowerShell 5.1. Long commands
 * are written to a temporary .ps1 (with a UTF-8 BOM so 5.1 parses non-ASCII
 * correctly) and run with `-File`.
 */
function buildPowerShellInvocation(
  command: string,
  forcePwsh7: boolean,
): ShellInvocation {
  const pwsh = forcePwsh7 ? resolvePwshCommand() : resolveWindowsPowerShellCommand();
  if (!pwsh) {
    throw new Error(
      forcePwsh7
        ? 'PowerShell 7 (pwsh) is not installed on this machine.'
        : 'Windows PowerShell (powershell.exe) is not available on this machine.',
    );
  }
  const common: string[] = ['-NoLogo', '-NoProfile', '-NonInteractive'];
  if (command.length <= MAX_INLINE_COMMAND_LENGTH) {
    return {
      cmd: pwsh,
      args: [...common, '-Command', PWSH_UTF8_PRELUDE + command],
      useShell: false,
    };
  }
  const dir = writeTempScriptDir(
    '.ps1',
    '\uFEFF' + PWSH_UTF8_PRELUDE + command, // BOM so Windows PowerShell 5.1 reads UTF-8
  );
  return {
    cmd: pwsh,
    args: [
      ...common,
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      join(dir, 'script.ps1'),
    ],
    useShell: false,
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

/** Run a POSIX shell via a temp .sh file when the command is huge. */
function buildPosixShellInvocation(
  shellBin: string,
  content: string,
): ShellInvocation {
  if (content.length <= MAX_INLINE_COMMAND_LENGTH) {
    return { cmd: shellBin, args: ['-c', content], useShell: false };
  }
  const dir = writeTempScriptDir('.sh', content);
  return {
    cmd: shellBin,
    args: [join(dir, 'script.sh')],
    useShell: false,
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

/**
 * Resolve how to spawn a shell-mode (non-node) command for the requested
 * shell kind and current platform. Node commands are handled by callers.
 * On Windows `auto` prefers Windows PowerShell 5.1 → pwsh 7+ → cmd.exe, so
 * "using PowerShell" actually uses PowerShell instead of always falling back
 * to cmd. Windows PowerShell 5.1 (powershell.exe) is tried before pwsh (7+)
 * because it ships with every Windows install and matches the model's
 * expectation of "powershell".
 */
function resolveShellInvocation(shell: ShellKind, command: string): ShellInvocation {
  if (process.platform === 'win32') {
    if (shell === 'cmd') return buildCmdInvocation(command);
    if (shell === 'powershell' || shell === 'pwsh') {
      return buildPowerShellInvocation(command, shell === 'pwsh');
    }
    if (PREFER_POWERSHELL_ON_WINDOWS) {
      if (resolveWindowsPowerShellCommand()) {
        return buildPowerShellInvocation(command, false);
      }
      if (resolvePwshCommand()) return buildPowerShellInvocation(command, true);
    }
    return buildCmdInvocation(command);
  }

  // POSIX
  if (shell === 'cmd' || shell === 'powershell' || shell === 'pwsh') {
    throw new Error(`Shell '${shell}' is only supported on Windows.`);
  }
  if (shell === 'bash' || shell === 'zsh') {
    return buildPosixShellInvocation(shell, `${RC_SOURCE_SNIPPET}${command}`);
  }
  const invocation = buildShellInvocation(command);
  if (invocation) {
    return buildPosixShellInvocation(invocation.cmd, `${RC_SOURCE_SNIPPET}${command}`);
  }
  return { cmd: command, args: [], useShell: true };
}

// ---------------------------------------------------------------------

export async function cliRoutes(fastify: FastifyInstance) {
  // POST /api/cli/stream - SSE stream of command execution
  fastify.post('/stream', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { command, cwd, timeout = 30000, approved = false } = request.body as any;
    if (!command || typeof command !== 'string') {
      return reply.code(400).send({ code: -1, message: "Missing or invalid 'command' parameter" });
    }

    // Security: disallow dangerous commands unless user approved it on the frontend
    if (!approved && isDangerousCommand(command)) {
      return reply.code(403).send({ code: -1, message: 'Command rejected for security reasons' });
    }

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });

    const abortController = new AbortController();

    // Resolve the command and determine how to spawn it.
    const shellRaw = (request.body as any)?.shell;
    const shell = isValidShellKind(shellRaw) ? shellRaw : 'auto';

    let resolvedCommand = command;
    let resolvedArgs: string[] = [];
    let useShell = true; // Whether spawn should use shell:true
    let cleanup: (() => void) | undefined;

    if (/^node\b/.test(command.trim())) {
      // Node commands: resolve to an explicit binary, no shell needed.
      const parts = command.trim().split(/\s+/);
      resolvedCommand = resolveNodeCommand();
      resolvedArgs = parts.slice(1);
      useShell = false;
    } else {
      let invocation: ShellInvocation;
      try {
        invocation = resolveShellInvocation(shell, command);
      } catch (e: any) {
        return reply
          .code(400)
          .send({ code: -1, message: e?.message || 'Invalid shell selection' });
      }
      resolvedCommand = invocation.cmd;
      resolvedArgs = invocation.args;
      useShell = invocation.useShell;
      cleanup = invocation.cleanup;
    }

    const child = spawn(resolvedCommand, resolvedArgs, {
      shell: useShell,
      cwd: cwd || process.cwd(),
      signal: abortController.signal,
      env: getEncodingEnv(),
      windowsHide: true,
    });

    const timer = setTimeout(() => {
      abortController.abort();
      child.kill('SIGTERM');
    }, timeout);

    const push = (type: string, data: any) => {
      const line = JSON.stringify({ type, data }) + '\n';
      reply.raw.write(line);
    };

    // stdout and stderr are independent byte streams, so each gets its own
    // streaming decoder to correctly reassemble multi-byte UTF-8 chars that
    // are split across chunks.
    const stdoutDecoder = createStreamOutputDecoder();
    const stderrDecoder = createStreamOutputDecoder();

    child.stdout?.on('data', (chunk: Buffer) => {
      push('stdout', stdoutDecoder.decode(chunk));
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      push('stderr', stderrDecoder.decode(chunk));
    });

    child.on('close', (exitCode) => {
      clearTimeout(timer);
      const stdoutTail = stdoutDecoder.flush();
      const stderrTail = stderrDecoder.flush();
      if (stdoutTail) push('stdout', stdoutTail);
      if (stderrTail) push('stderr', stderrTail);
      push('done', { exitCode });
      if (cleanup) cleanup();
      reply.raw.end();
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      push('error', err.message);
      if (cleanup) cleanup();
      reply.raw.end();
    });

    request.raw.on('close', () => {
      clearTimeout(timer);
      child.kill();
      if (cleanup) cleanup();
    });
  });

  // POST /api/cli/exec
  fastify.post('/exec', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { command, cwd, shell: shellRaw } = request.body as any;
    if (!command) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing command' });
    }
    const shell = isValidShellKind(shellRaw) ? (shellRaw as ShellKind) : 'auto';
    try {
      const options: any = {
        maxBuffer: 1024 * 1024 * 10,
        env: getEncodingEnv(),
        encoding: 'buffer', // receive raw bytes, decode manually by platform encoding
      };
      if (cwd) options.cwd = cwd;

      const isNodeCommand = /^node\b/.test(command.trim());

      let stdoutBuf: Buffer;
      let stderrBuf: Buffer;

      if (isNodeCommand) {
        // Resolve 'node' to an explicit binary path and run via the shell.
        const result = await execAsync(resolveCommandForExec(command), options);
        stdoutBuf = result.stdout as unknown as Buffer;
        stderrBuf = result.stderr as unknown as Buffer;
      } else {
        let invocation: ShellInvocation;
        try {
          invocation = resolveShellInvocation(shell, command);
        } catch (e: any) {
          return reply.code(400).send({
            code: 400,
            data: null,
            message: e?.message || 'Invalid shell selection',
          });
        }
        try {
          if (invocation.useShell) {
            // String command routed through the shell (cmd string path).
            const result = await execAsync(invocation.cmd, options);
            stdoutBuf = result.stdout as unknown as Buffer;
            stderrBuf = result.stderr as unknown as Buffer;
          } else {
            // argv-based: PowerShell / temp script file / POSIX shell.
            const result = await execFileAsync(
              invocation.cmd,
              invocation.args,
              options,
            );
            stdoutBuf = result.stdout as unknown as Buffer;
            stderrBuf = result.stderr as unknown as Buffer;
          }
        } finally {
          if (invocation.cleanup) invocation.cleanup();
        }
      }

      return {
        code: 0,
        data: {
          stdout: decodeBufferOutput(stdoutBuf),
          stderr: decodeBufferOutput(stderrBuf),
        },
        message: '',
      };
    } catch (err: any) {
      const safeDecode = (v: any) => (Buffer.isBuffer(v) ? decodeBufferOutput(v) : (v || ''));
      return {
        code: 1,
        data: {
          stdout: safeDecode(err.stdout),
          stderr: safeDecode(err.stderr) || (err.message || ''),
        },
        message: 'Command execution failed',
      };
    }
  });

  fastify.get('/exec', async () => ({ code: 0, data: '', message: '' }));
}
