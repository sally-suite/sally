import { FastifyInstance } from 'fastify';
import { exec, spawn } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export async function cliRoutes(fastify: FastifyInstance) {
  // POST /api/cli/stream - SSE stream of command execution
  fastify.post('/stream', async (request, reply) => {
    const email = request.headers['email'] || request.headers['user-email'] || '';
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { command, cwd } = request.body as any;
    if (!command) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing command' });
    }

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const child = spawn(command, [], {
      shell: true,
      cwd: cwd || process.cwd(),
    });

    let stdout = '';
    let stderr = '';

    child.stdout?.on('data', (data: Buffer) => {
      const text = data.toString();
      stdout += text;
      reply.raw.write(`data: ${JSON.stringify({ type: 'stdout', text })}\n\n`);
    });

    child.stderr?.on('data', (data: Buffer) => {
      const text = data.toString();
      stderr += text;
      reply.raw.write(`data: ${JSON.stringify({ type: 'stderr', text })}\n\n`);
    });

    child.on('close', (code: number | null) => {
      reply.raw.write(`data: ${JSON.stringify({ type: 'close', code, stdout, stderr })}\n\n`);
      reply.raw.end();
    });

    child.on('error', (err: Error) => {
      reply.raw.write(`data: ${JSON.stringify({ type: 'error', message: err.message })}\n\n`);
      reply.raw.end();
    });

    request.raw.on('close', () => {
      child.kill();
    });
  });

  // POST /api/cli/exec
  fastify.post('/exec', async (request, reply) => {
    const email = request.headers['email'] || request.headers['user-email'] || '';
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
      const { stdout, stderr } = await execAsync(command, options);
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