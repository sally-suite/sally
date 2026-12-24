/**
 * Windows subprocess encoding utilities, shared by the legacy CLI routes
 * (`routes/cli.ts`) and the server-side agent-loop shell tool
 * (`services/agent-loop/tools/shell.ts`).
 *
 * Addresses the classic Windows mojibake problem: console-subsystem programs
 * emit bytes in the system OEM code page (cp936 on Simplified Chinese
 * Windows) when their stdout is a pipe, while Node's default utf8 decoding
 * turns those bytes into garbage. Two complementary strategies:
 *
 * 1. Encourage UTF-8 output at spawn time - UTF-8 env vars (`getEncodingEnv`)
 *    and a PowerShell prelude that forces [Console]::OutputEncoding to UTF-8.
 * 2. Decode defensively - strict UTF-8 first, falling back to the detected
 *    OEM code page when the bytes are not valid UTF-8 (legacy GBK tools).
 *
 * Every function here is platform-gated: on non-Windows hosts the behavior
 * degrades to plain UTF-8, identical to `Buffer.toString('utf8')`, so macOS
 * code paths are unaffected.
 * @module utils/shell-encoding
 */

import { execSync } from 'child_process';
import { join } from 'path';
import * as iconv from 'iconv-lite';

let cachedUnixShell: string | null = null;

/**
 * Pick the login shell used to run subprocess commands on Unix hosts.
 * Prefers the user's SHELL env var; falls back per-platform because Linux
 * server deployments (Docker/systemd) usually have no SHELL set and no
 * zsh installed — /bin/zsh as a hardcoded fallback fails there with
 * spawn ENOENT ("no zsh"). zsh is only the right default on macOS.
 *
 * On Linux we probe for the first available shell instead of hardcoding
 * /bin/bash: minimal images such as Alpine (busybox) ship only /bin/sh,
 * and a missing binary surfaces to users as `spawn /bin/bash ENOENT`.
 */
export function getDefaultShell(): string {
  if (process.env.SHELL) return process.env.SHELL;
  if (process.platform === 'darwin') return '/bin/zsh';
  if (cachedUnixShell) return cachedUnixShell;
  const candidates = ['/bin/bash', '/usr/bin/bash', '/bin/sh'];
  for (const shell of candidates) {
    try {
      execSync(`[ -x ${shell} ]`, { stdio: 'ignore' });
      cachedUnixShell = shell;
      return shell;
    } catch {
      // Not present / not executable - try the next candidate.
    }
  }
  return '/bin/sh';
}

/** Quote a string for cmd.exe / reg.exe command lines (Windows flavor). */
export function quoteShellArg(value: string): string {
  if (process.platform === 'win32') {
    return `"${value.replace(/"/g, '""')}"`;
  }

  return `'${value.replace(/'/g, `'\\''`)}'`;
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
export function windowsSystemPaths(): string[] {
  const systemRoot = process.env.SystemRoot || 'C:\\Windows';
  return [
    join(systemRoot, 'System32'),
    systemRoot,
    join(systemRoot, 'System32', 'Wbem'),
    join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0'),
  ];
}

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
    // Registry read failed - fall through to system-level PATH
  }
  cachedUserPathEntry = { value, expiresAt: now + PATH_CACHE_TTL_MS };
  return value;
}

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
    // Registry read failed - fall through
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
export function getEncodingEnv(): Record<string, string> {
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
    // omit System32 - without it, built-in tools like chcp/reg would be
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

/**
 * PowerShell's own text layer defaults to UTF-8, but that does not
 * guarantee [Console]::OutputEncoding is UTF-8 when PowerShell is launched
 * non-interactively with redirected stdio (our case, via Node's spawn/
 * exec) - this is what PowerShell uses to decode bytes coming back from any
 * native console program *it* launches internally. On some locales (seen
 * with Korean, code page 949) this still falls back to the system OEM code
 * page, corrupting non-ASCII output even though our own subprocess is
 * already forced to UTF-8. $OutputEncoding covers the reverse direction
 * (text PowerShell sends into a native command's stdin via the pipeline).
 * try/catch guards the rare case of no real console handle being available.
 *
 * Prepend this to any command executed via powershell.exe / pwsh.exe.
 */
export const PWSH_UTF8_PRELUDE =
  "try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}; " +
  "try { $OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}; ";

// ---------------------------------------------------------------------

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
  acp: string; // "ANSI" code page - locale for non-Unicode GUI programs
  oemcp: string; // "OEM" code page - governs console-subsystem byte I/O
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
export function detectWindowsCodePages(): WindowsCodePages {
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

/**
 * Console-subsystem byte encoding ("OEM" code page). Use this to decode a
 * spawned subprocess's stdout/stderr - it's what governs the bytes cmd.exe
 * built-ins and legacy console tools emit when their output is redirected
 * through a pipe, which is the case for every command we spawn.
 */
export function detectWindowsConsoleEncoding(): string {
  return detectWindowsCodePages().oemcp;
}

/**
 * Decode a complete subprocess output buffer.
 *
 * Subprocesses are launched with UTF-8 forced (chcp 65001 on Windows plus
 * PYTHONUTF8 / LANG / LC_ALL env vars, and the PowerShell UTF-8 prelude),
 * and modern CLIs (Node.js based) always write UTF-8 bytes to the pipe. We
 * therefore decode as UTF-8 first; if the bytes are not valid UTF-8 (legacy
 * native tools that ignore the code page and still emit ANSI/GBK), fall back
 * to the system console code page.
 *
 * On non-Windows platforms this is a plain UTF-8 decode - identical to the
 * previous behavior on macOS/Linux.
 */
export function decodeBufferOutput(buffer: Buffer): string {
  if (process.platform !== 'win32') {
    return buffer.toString('utf8');
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    // Invalid UTF-8 - legacy GBK/ANSI output.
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
export function createStreamOutputDecoder() {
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
      // Invalid UTF-8 - switch to the system ANSI code page for the rest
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
        // Trailing incomplete UTF-8 sequence - nothing to flush.
      }
    }
    utf8Decoder = null;
    return '';
  }

  return { decode, flush };
}
