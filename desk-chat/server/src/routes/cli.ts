import { FastifyInstance } from 'fastify';
import { exec, spawn } from 'child_process';
import { accessSync, constants, realpathSync } from 'fs';
import { delimiter, join } from 'path';
import { promisify } from 'util';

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
    }

    const isNodeCommand = /^node\b/.test(command.trim());
    const child = spawn(resolvedCommand, resolvedArgs, {
      shell: !isNodeCommand,
      cwd: cwd || process.cwd(),
      signal: abortController.signal,
    });

    const push = (type: string, data: any) => {
      const line = JSON.stringify({ type, data }) + '\n';
      reply.raw.write(line);
    };

    child.stdout?.on('data', (chunk: Buffer) => {
      push('stdout', chunk.toString());
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      push('stderr', chunk.toString());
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
      const options: any = { maxBuffer: 1024 * 1024 * 10 };
      if (cwd) options.cwd = cwd;
      const { stdout, stderr } = await execAsync(resolveCommandForExec(command), options);
      return { code: 0, data: { stdout, stderr }, message: '' };
    } catch (err: any) {
      return {
        code: 1,
        data: { stdout: err.stdout || '', stderr: err.stderr || err.message },
        message: 'Command execution failed',
      };
    }
  });

  fastify.get('/exec', async () => ({ code: 0, data: '', message: '' }));
}
