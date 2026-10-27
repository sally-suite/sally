import { FastifyInstance } from 'fastify';
import { exec, execFile, execSync, spawn } from 'child_process';
import { accessSync, constants, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path, { delimiter, join } from 'path';
import { promisify } from 'util';
import * as iconv from 'iconv-lite';
import { resolveProjectRootForUser, isSubPath, httpError } from '../utils/sandbox';
import { getDefaultShell } from '../utils/shell-encoding';
import { buildCorsHeaders } from '../utils/cors';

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

  const shell = getDefaultShell();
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
// TTL cache for the registry PATH reads below. Without this, every single
// /exec or /stream request would spawn a synchronous `reg.exe` child process
// (blocking the Node event loop) twice per request. 10s keeps freshly
// installed CLI tools available quickly while avoiding that per-request cost.
const PATH_CACHE_TTL_MS = 10_000;
interface TtlCacheEntry {
  value: string;
  expiresAt: number;
}
let cachedUserPathEntry: TtlCacheEntry | null = null;
let cachedSystemPathEntry: TtlCacheEntry | null = null;

function readWindowsUserPath(): string {
  const now = Date.now();
  if (cachedUserPathEntry && cachedUserPathEntry.expiresAt > now) {
    return cachedUserPathEntry.value;
  }
  let value = '';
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
      value = m[1].trim();
    }
  } catch {
    // Registry read failed — fall through to system-level PATH
  }
  cachedUserPathEntry = { value, expiresAt: now + PATH_CACHE_TTL_MS };
  return value;
}

/**
 * Read the latest system-level PATH from the Windows registry.
 * Covers tools installed for all users (e.g. via elevated installers).
 */
function readWindowsSystemPath(): string {
  const now = Date.now();
  if (cachedSystemPathEntry && cachedSystemPathEntry.expiresAt > now) {
    return cachedSystemPathEntry.value;
  }
  let value = '';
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
      value = m[1].trim();
    }
  } catch {
    // Registry read failed — fall through
  }
  cachedSystemPathEntry = { value, expiresAt: now + PATH_CACHE_TTL_MS };
  return value;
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
 * PowerShell 7's own text layer defaults to UTF-8, but that does not
 * guarantee [Console]::OutputEncoding is UTF-8 when pwsh is launched
 * non-interactively with redirected stdio (our case, via Node's spawn/
 * execFile) — this is what pwsh uses to decode bytes coming back from any
 * native console program *it* launches internally. On some locales (seen
 * with Korean, code page 949) this still falls back to the system OEM code
 * page, corrupting non-ASCII output even though our own subprocess is
 * already forced to UTF-8. $OutputEncoding covers the reverse direction
 * (text PowerShell sends into a native command's stdin via the pipeline).
 * try/catch guards the rare case of no real console handle being available.
 */
const PWSH_UTF8_PRELUDE =
  "try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}; " +
  "try { $OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}; ";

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

interface WindowsCodePages {
  acp: string; // "ANSI" code page — locale for non-Unicode GUI programs
  oemcp: string; // "OEM" code page — governs console-subsystem byte I/O
  // (cmd.exe built-ins, legacy console tools) even when output is piped.
  // This is the one relevant to decoding a spawned subprocess's
  // stdout/stderr bytes; ACP and OEMCP happen to coincide on
  // Simplified Chinese Windows (both 936) but can differ on other
  // locales (e.g. Western European: ACP 1252 vs OEMCP 850).
}

let cachedCodePages: WindowsCodePages | null = null;

/**
 * Detect the current Windows ACP and OEMCP together in a single reg query.
 * Result is cached for the process lifetime to avoid spawning a child
 * process on every chunk decode.
 */
function detectWindowsCodePages(): WindowsCodePages {
  if (cachedCodePages) return cachedCodePages;
  if (process.platform !== 'win32') {
    cachedCodePages = { acp: 'utf-8', oemcp: 'utf-8' };
    return cachedCodePages;
  }
  // Fallback assumes Simplified Chinese Windows (most common GBK scenario).
  const fallback: WindowsCodePages = { acp: 'cp936', oemcp: 'cp936' };
  try {
    // Absolute path to reg.exe so detection never depends on the
    // subprocess PATH (which may omit System32 when the Electron app
    // is launched by double-click).
    const reg = quoteShellArg(
      join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe'),
    );
    const out = execSync(
      `${reg} query "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Nls\\CodePage"`,
      { encoding: 'utf8' },
    );
    const acpMatch = out.match(/\bACP\s+REG_SZ\s+(\d+)/);
    const oemMatch = out.match(/\bOEMCP\s+REG_SZ\s+(\d+)/);
    cachedCodePages = {
      acp: (acpMatch && CODEPAGE_MAP[acpMatch[1]]) || fallback.acp,
      oemcp: (oemMatch && CODEPAGE_MAP[oemMatch[1]]) || fallback.oemcp,
    };
  } catch {
    cachedCodePages = fallback;
  }
  return cachedCodePages;
}

/** Non-Unicode program locale ("ANSI" code page). Kept for compatibility. */
function detectWindowsAnsiEncoding(): string {
  return detectWindowsCodePages().acp;
}

/**
 * Console-subsystem byte encoding ("OEM" code page). Use this to decode a
 * spawned subprocess's stdout/stderr — it's what governs the bytes cmd.exe
 * built-ins and legacy console tools emit when their output is redirected
 * through a pipe, which is the case for every command this file spawns.
 */
function detectWindowsConsoleEncoding(): string {
  return detectWindowsCodePages().oemcp;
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
    return iconv.decode(buffer, detectWindowsConsoleEncoding());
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
    process.platform === 'win32' ? detectWindowsConsoleEncoding() : 'utf-8';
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
  /**
   * Resolve the working directory for a command execution, confined to the
   * user's project directory (sandbox). The request must carry `projectId`;
   * the resulting cwd is always inside the project root (symlinks resolved).
   *
   * @throws Error with statusCode for HTTP error codes.
   */
  async function resolveConfinedCwd(
    email: string,
    projectId: any,
    cwd?: string
  ): Promise<string> {
    const projectRoot = await resolveProjectRootForUser(
      projectId === undefined || projectId === null || projectId === ''
        ? 0
        : Number(projectId),
      email
    );

    if (!cwd) {
      return projectRoot;
    }

    const resolved = path.resolve(String(cwd));
    if (!isSubPath(projectRoot, resolved)) {
      throw httpError(403, 'cwd is outside the project directory');
    }
    // Symlink defense: the real location must also stay inside the project.
    try {
      const real = realpathSync(resolved);
      if (!isSubPath(projectRoot, real)) {
        throw httpError(403, 'cwd escapes the project directory via symlink');
      }
    } catch (err: any) {
      if (err?.statusCode) throw err;
      throw httpError(400, 'cwd does not exist');
    }
    return resolved;
  }

  // POST /api/cli/stream - SSE stream of command execution
  fastify.post('/stream', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { command, cwd, projectId, timeout: timeoutRaw = 30000, approved = false } = request.body as any;
    if (!command || typeof command !== 'string') {
      return reply.code(400).send({ code: -1, message: "Missing or invalid 'command' parameter" });
    }
    // Enterprise: hard-cap the timeout regardless of client input.
    const timeout = Math.min(Number(timeoutRaw) || 30000, 120000);

    // Confine cwd to the user's project directory BEFORE opening the SSE
    // stream so validation errors can still be sent as normal responses.
    let workDir: string;
    try {
      workDir = await resolveConfinedCwd(email, projectId, cwd);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, message: err.message });
    }

    // Security: disallow dangerous commands unless user approved it on the frontend
    if (!approved && isDangerousCommand(command)) {
      return reply.code(403).send({ code: -1, message: 'Command rejected for security reasons' });
    }

    // reply.raw.writeHead() hijacks the reply and bypasses @fastify/cors, so
    // CORS headers must be added manually (same as /api/chat_proxy).
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      ...buildCorsHeaders(request),
    });

    const abortController = new AbortController();

    // Resolve the command and determine how to spawn it.
    const shell = isValidShellKind(request.body?.shell)
      ? (request.body.shell as ShellKind)
      : 'auto';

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
      cwd: workDir,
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
    const { command, cwd, projectId, shell: shellRaw } = request.body as any;
    if (!command) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing command' });
    }

    // Confine cwd to the user's project directory (sandbox).
    let workDir: string;
    try {
      workDir = await resolveConfinedCwd(email, projectId, cwd);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ code: err.statusCode || 500, data: null, message: err.message });
    }

    const shell = isValidShellKind(shellRaw) ? (shellRaw as ShellKind) : 'auto';
    try {
      const options: any = {
        maxBuffer: 1024 * 1024 * 10,
        env: getEncodingEnv(),
        encoding: 'buffer', // receive raw bytes, decode manually by platform encoding
        cwd: workDir,
      };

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