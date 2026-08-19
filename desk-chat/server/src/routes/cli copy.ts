import { FastifyInstance } from 'fastify';
import { exec, execSync, spawn } from 'child_process';
import { accessSync, constants, realpathSync } from 'fs';
import { delimiter, join } from 'path';
import { promisify } from 'util';
import * as iconv from 'iconv-lite';

const execAsync = promisify(exec);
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

function quoteShellArg(value: string): string {
  if (process.platform === 'win32') {
    return `"${value.replace(/"/g, '""')}"`;
  }

  return `'${value.replace(/'/g, `'\\''`)}'`;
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

/**
 * Standard Windows system directories that must always be on PATH.
 *
 * When an Electron desktop app is launched by double-clicking its icon,
 * the process may inherit a minimal PATH that omits System32. Built-in
 * tools like chcp and reg live in System32, so without these entries
 * subprocesses would fail with "not recognized as an internal or external
 * command".
 */
function windowsSystemPaths(): string[] {
  const systemRoot = process.env.SystemRoot || 'C:\\Windows';
  return [
    join(systemRoot, 'System32'),
    systemRoot,
    join(systemRoot, 'System32', 'Wbem'),
    join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0'),
  ];
}

/**
 * Read the latest user-level PATH from the Windows registry.
 * Install scripts (e.g. `irm | iex`) typically write to
 * HKCU\Environment\Path via [Environment]::SetEnvironmentVariable().
 * The current process does not pick up these changes automatically,
 * so we query the registry on every invocation to ensure newly
 * installed CLI tools are immediately available.
 */
function readWindowsUserPath(): string {
  try {
    // Use an absolute path to reg.exe so the query never depends on PATH,
    // which may be incomplete when the app is launched by double-click.
    const reg = quoteShellArg(
      join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe'),
    );
    const out = execSync(`${reg} query "HKCU\\Environment" /v Path`, {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const m = out.match(/Path\s+REG_(?:SZ|EXPAND_SZ)\s+([^\r\n]+)/);
    if (m && m[1].trim()) {
      return m[1].trim();
    }
  } catch {
    // Registry read failed — fall through to system-level PATH
  }
  return '';
}

/**
 * Read the latest system-level PATH from the Windows registry.
 * Covers tools installed for all users (e.g. via elevated installers).
 */
function readWindowsSystemPath(): string {
  try {
    const reg = quoteShellArg(
      join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe'),
    );
    const out = execSync(
      `${reg} query "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment" /v Path`,
      { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] },
    );
    const m = out.match(/Path\s+REG_(?:SZ|EXPAND_SZ)\s+([^\r\n]+)/);
    if (m && m[1].trim()) {
      return m[1].trim();
    }
  } catch {
    // Registry read failed — fall through
  }
  return '';
}

/**
 * Build environment variables that enforce UTF-8 encoding for subprocesses.
 * This addresses Windows GBK/code-page-936 issues where CLI tools default
 * to the system ANSI code page instead of UTF-8.
 *
 * On Windows, also merges the latest user-level and system-level PATH from
 * the registry so that CLI tools installed by scripts (e.g. `irm | iex`)
 * are immediately available without restarting the application.
 */
function getEncodingEnv(): Record<string, string> {
  const extra: Record<string, string> = {
    PYTHONIOENCODING: 'utf-8',
    PYTHONUTF8: '1',
    LANG: 'en_US.UTF-8',
    LC_ALL: 'en_US.UTF-8',
  };

  // .NET / PowerShell
  if (process.platform === 'win32') {
    extra.DOTNET_CLI_UI_LANGUAGE = 'en';
    extra.DOTNET_SYSTEM_GLOBALIZATION_INVARIANT = 'false';
  }

  const env = { ...process.env, ...extra } as Record<string, string>;

  // On Windows, merge the latest registry PATH entries so that CLI tools
  // installed after the application started are immediately findable.
  if (process.platform === 'win32') {
    const existingParts = (env.PATH || '').split(';').filter(Boolean);
    const existingLower = new Set(existingParts.map((p) => p.toLowerCase()));

    // Ensure standard system directories are always on PATH. When the
    // Electron app is launched by double-click, the inherited PATH may
    // omit System32 — without it, built-in tools like chcp/reg would be
    // "not found" inside subprocesses.
    for (const sysPath of windowsSystemPaths()) {
      if (!existingLower.has(sysPath.toLowerCase())) {
        existingParts.unshift(sysPath);
        existingLower.add(sysPath.toLowerCase());
      }
    }

    // System-level PATH first (higher priority), then user-level PATH
    for (const regPath of [readWindowsSystemPath(), readWindowsUserPath()]) {
      if (!regPath) continue;
      for (const part of regPath.split(';').filter(Boolean)) {
        if (!existingLower.has(part.toLowerCase())) {
          existingParts.push(part);
          existingLower.add(part.toLowerCase());
        }
      }
    }

    env.PATH = existingParts.join(';');
  }

  return env;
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

// ---------- Windows code-page detection & decoding utilities ----------

// Windows code page -> iconv-lite encoding name mapping
const CODEPAGE_MAP: Record<string, string> = {
  '936': 'cp936',   // Simplified Chinese GBK
  '950': 'cp950',   // Traditional Chinese Big5
  '932': 'cp932',   // Japanese Shift-JIS
  '949': 'cp949',   // Korean
  '65001': 'utf-8', // UTF-8
  '437': 'cp437',   // English default
  '850': 'cp850',
  '1252': 'windows-1252',
};

let cachedWindowsEncoding: string | null = null;

/**
 * Detect the current Windows system ANSI code page.
 * Result is cached for the process lifetime to avoid spawning a child
 * process on every chunk decode.
 */
function detectWindowsAnsiEncoding(): string {
  if (cachedWindowsEncoding) return cachedWindowsEncoding;
  if (process.platform !== 'win32') {
    cachedWindowsEncoding = 'utf-8';
    return cachedWindowsEncoding;
  }
  try {
    // Absolute path to reg.exe so detection never depends on the
    // subprocess PATH (which may omit System32 when the Electron app
    // is launched by double-click).
    const reg = quoteShellArg(
      join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe'),
    );
    const out = execSync(
      `${reg} query "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Nls\\CodePage" /v ACP`,
      { encoding: 'utf8' },
    );
    const match = out.match(/ACP\s+REG_SZ\s+(\d+)/);
    const cp = match?.[1];
    cachedWindowsEncoding = (cp && CODEPAGE_MAP[cp]) || 'cp936';
  } catch {
    // Fallback for Simplified Chinese Windows (most common GBK scenario)
    cachedWindowsEncoding = 'cp936';
  }
  return cachedWindowsEncoding;
}

/**
 * Decode a complete subprocess output buffer.
 *
 * Subprocesses are launched with UTF-8 forced (chcp 65001 on Windows plus
 * PYTHONUTF8 / LANG / LC_ALL env vars), and modern CLIs such as officecli
 * (Node.js based) always write UTF-8 bytes to the pipe. We therefore decode
 * as UTF-8 first; if the bytes are not valid UTF-8 (legacy native tools that
 * ignore the code page and still emit ANSI/GBK), fall back to the system
 * ANSI code page.
 */
function decodeBufferOutput(buffer: Buffer): string {
  if (process.platform !== 'win32') {
    return buffer.toString('utf8');
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    // Invalid UTF-8 — legacy GBK/ANSI output.
    return iconv.decode(buffer, detectWindowsAnsiEncoding());
  }
}

/**
 * Create a streaming decoder for chunked subprocess output (SSE stream).
 *
 * Keeps a persistent TextDecoder so a multi-byte UTF-8 character split
 * across two chunks is correctly reassembled. If a chunk contains bytes
 * that are not valid UTF-8 (legacy GBK tools), the UTF-8 decoder is
 * abandoned and all subsequent chunks are decoded with the system ANSI
 * code page. On Windows, stdout and stderr must each have their own
 * decoder because the two are independent byte streams.
 */
function createStreamOutputDecoder() {
  const ansiEncoding =
    process.platform === 'win32' ? detectWindowsAnsiEncoding() : 'utf-8';
  let utf8Decoder: TextDecoder | null = new TextDecoder('utf-8', {
    fatal: true,
  });
  // Start in UTF-8 streaming mode on every platform (subprocesses are
  // forced to UTF-8). Only switch to the ANSI code page after a chunk
  // fails strict UTF-8 validation, which indicates a legacy tool that
  // ignores the code page and still emits ANSI/GBK bytes.
  let useAnsi = false;

  function decode(chunk: Buffer): string {
    if (useAnsi || !utf8Decoder) {
      return iconv.decode(chunk, ansiEncoding);
    }
    try {
      return utf8Decoder.decode(chunk, { stream: true });
    } catch {
      // Invalid UTF-8 — switch to the system ANSI code page for the rest
      // of the stream. Bytes still buffered in the abandoned UTF-8 decoder
      // are dropped; this only happens at a UTF-8/ANSI mixing boundary,
      // which is acceptable.
      useAnsi = true;
      utf8Decoder = null;
      return iconv.decode(chunk, ansiEncoding);
    }
  }

  function flush(): string {
    if (utf8Decoder && !useAnsi) {
      try {
        const tail = utf8Decoder.decode();
        utf8Decoder = null;
        return tail;
      } catch {
        // Trailing incomplete UTF-8 sequence — nothing to flush.
      }
    }
    utf8Decoder = null;
    return '';
  }

  return { decode, flush };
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
    const timer = setTimeout(() => {
      abortController.abort();
      child.kill('SIGTERM');
    }, timeout);

    // Resolve the command and determine how to spawn it.
    let resolvedCommand = command;
    let resolvedArgs: string[] = [];
    let useShell = true; // Whether spawn should use shell:true

    if (/^node\b/.test(command.trim())) {
      // Node commands: resolve to an explicit binary, no shell needed.
      const parts = command.trim().split(/\s+/);
      resolvedCommand = resolveNodeCommand();
      resolvedArgs = parts.slice(1);
      useShell = false;
    } else if (process.platform === 'win32') {
      // On Windows, prepend chcp 65001 so that cmd.exe (spawned via shell:true)
      // uses UTF-8 instead of the default GBK/CP936 code page.
      // PATH is handled by getEncodingEnv() which merges registry entries.
      resolvedCommand = prependWindowsUtf8(command);
    } else {
      // On macOS/Linux, use the user's shell with rc source to ensure
      // the full user PATH (including directories like ~/.local/bin
      // that CLI installers add to ~/.zshrc / ~/.bashrc) is available.
      const invocation = buildShellInvocation(command);
      if (invocation) {
        resolvedCommand = invocation.cmd;
        resolvedArgs = invocation.args;
        useShell = false; // We're already spawning the shell directly
      }
    }

    const child = spawn(resolvedCommand, resolvedArgs, {
      shell: useShell,
      cwd: cwd || process.cwd(),
      signal: abortController.signal,
      env: getEncodingEnv(),
      windowsHide: true,
    });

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
      reply.raw.end();
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      push('error', err.message);
      reply.raw.end();
    });

    request.raw.on('close', () => {
      clearTimeout(timer);
      child.kill();
    });
  });

  // POST /api/cli/exec
  fastify.post('/exec', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { command, cwd } = request.body as any;
    if (!command) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing command' });
    }
    try {
      const options: any = {
        maxBuffer: 1024 * 1024 * 10,
        env: getEncodingEnv(),
        encoding: 'buffer', // receive raw bytes, decode manually by platform encoding
      };
      if (cwd) options.cwd = cwd;

      // Resolve the command string for execAsync.
      // - Node commands: replace 'node' with the resolved binary path.
      // - Windows: prepend chcp 65001 for UTF-8 encoding.
      // - macOS/Linux (non-node): wrap with rc source to load user PATH.
      let execCommand: string;
      const trimmedCommand = command.trim();
      if (/^node\b/.test(trimmedCommand)) {
        execCommand = resolveCommandForExec(command);
      } else if (process.platform === 'win32') {
        execCommand = resolveCommandForExec(prependWindowsUtf8(command));
      } else {
        // Source user shell rc files before running the command so that
        // CLI tools installed by scripts (e.g. curl|bash) are findable.
        const shell = process.env.SHELL || '/bin/zsh';
        const wrapper = `${RC_SOURCE_SNIPPET}${command}`;
        execCommand = `${shell} -c ${quoteShellArg(wrapper)}`;
      }

      const { stdout, stderr } = await execAsync(execCommand, options);
      return {
        code: 0,
        data: {
          stdout: decodeBufferOutput(stdout as unknown as Buffer),
          stderr: decodeBufferOutput(stderr as unknown as Buffer),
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