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
 * Build environment variables that enforce UTF-8 encoding for subprocesses.
 * This addresses Windows GBK/code-page-936 issues where CLI tools default
 * to the system ANSI code page instead of UTF-8.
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

  return { ...process.env, ...extra } as Record<string, string>;
}

/**
 * On Windows, prepend a `chcp 65001` command so that shell-built-in commands
 * (cmd.exe) use UTF-8 instead of the system default GBK/CP936.
 * `> nul` suppresses the "Active code page: 65001" banner.
 */
function prependWindowsUtf8(command: string): string {
  if (process.platform !== 'win32') {
    return command;
  }
  // Only prepend for shell-mode commands (non-node direct spawn).
  if (/^node\b/.test(command.trim())) {
    return command;
  }
  return `chcp 65001 > nul && ${command}`;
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
    const out = execSync(
      'reg query "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Nls\\CodePage" /v ACP',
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
 * Decode subprocess output Buffer.
 * - Non-Windows: decode as UTF-8
 * - Windows: decode using the system ANSI code page (usually cp936/GBK)
 */
function decodeOutput(chunk: Buffer): string {
  if (process.platform !== 'win32') {
    return chunk.toString('utf8');
  }
  const encoding = detectWindowsAnsiEncoding();
  if (encoding === 'utf-8') {
    return chunk.toString('utf8');
  }
  return iconv.decode(chunk, encoding);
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

    // Prefer the user's system Node.js; fall back to the bundled runtime.
    let resolvedCommand = command;
    let resolvedArgs: string[] = [];

    if (/^node\b/.test(command.trim())) {
      const parts = command.trim().split(/\s+/);
      resolvedCommand = resolveNodeCommand();
      resolvedArgs = parts.slice(1);
    } else if (process.platform === 'win32') {
      // On Windows, prepend chcp 65001 so that cmd.exe (spawned via shell:true)
      // uses UTF-8 instead of the default GBK/CP936 code page.
      resolvedCommand = prependWindowsUtf8(command);
    }

    const isNodeCommand = /^node\b/.test(command.trim());
    const child = spawn(resolvedCommand, resolvedArgs, {
      shell: !isNodeCommand,
      cwd: cwd || process.cwd(),
      signal: abortController.signal,
      env: getEncodingEnv(),
      windowsHide: true,
    });

    const push = (type: string, data: any) => {
      const line = JSON.stringify({ type, data }) + '\n';
      reply.raw.write(line);
    };

    child.stdout?.on('data', (chunk: Buffer) => {
      push('stdout', decodeOutput(chunk));
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      push('stderr', decodeOutput(chunk));
    });

    child.on('close', (exitCode) => {
      clearTimeout(timer);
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
      const { stdout, stderr } = await execAsync(
        resolveCommandForExec(prependWindowsUtf8(command)),
        options,
      );
      return {
        code: 0,
        data: {
          stdout: decodeOutput(stdout as unknown as Buffer),
          stderr: decodeOutput(stderr as unknown as Buffer),
        },
        message: '',
      };
    } catch (err: any) {
      const safeDecode = (v: any) => (Buffer.isBuffer(v) ? decodeOutput(v) : (v || ''));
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