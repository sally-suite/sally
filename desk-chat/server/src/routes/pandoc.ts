import { FastifyInstance } from 'fastify';
import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

const execAsync = promisify(exec);

export async function pandocRoutes(fastify: FastifyInstance) {
  // POST /api/pandoc/convert
  fastify.post('/convert', async (request, reply) => {
    const email = request.headers['email'] || request.headers['user-email'] || '';
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { content, from = 'markdown', to = 'docx' } = request.body as any;
    if (!content) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing content' });
    }

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pandoc-'));
    const inputFile = path.join(tmpDir, `input.${from}`);
    const outputFile = path.join(tmpDir, `output.${to}`);

    try {
      await fs.writeFile(inputFile, content, 'utf-8');
      await execAsync(`pandoc "${inputFile}" -f ${from} -t ${to} -o "${outputFile}"`);
      const buffer = await fs.readFile(outputFile);
      const base64 = buffer.toString('base64');
      return { code: 0, data: { base64, format: to }, message: '' };
    } catch (err: any) {
      return { code: 1, data: null, message: err.message || 'Conversion failed' };
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  });

  fastify.get('/convert', async () => ({ code: 0, data: '', message: '' }));
}
