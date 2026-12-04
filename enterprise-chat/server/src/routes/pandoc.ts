import { FastifyInstance } from 'fastify';
import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
// pdfjs-dist is a pure ES Module. TypeScript (module: CommonJS) would convert
// a plain import() into require(), which fails for .mjs files. Using a
// Function-wrapped import prevents that transformation so the native ESM
// loader is used at runtime.
const _esmImport = new Function('specifier', 'return import(specifier)') as (s: string) => Promise<any>;

// pdfjs-dist (legacy build) references browser globals such as DOMMatrix at
// module load time. They are unavailable on Node < 22, so provide a minimal
// stub. Text extraction never actually uses matrix math, so an empty stub is
// sufficient.
type AnyRecord = Record<string, any>;
const DOMMatrixStub = class DOMMatrixStub {
  static fromString(): any { return new DOMMatrixStub(); }
  static fromArray(_arr?: number[]): any { return new DOMMatrixStub(); }
  static fromMatrix(_m?: AnyRecord): any { return new DOMMatrixStub(); }
  constructor(_init?: string | number[]) {}
} as unknown as { new (...args: any[]): any };
const g = globalThis as unknown as AnyRecord;
if (!g.DOMMatrix) g.DOMMatrix = DOMMatrixStub;
if (!g.DOMPoint) g.DOMPoint = class DOMPoint { constructor(_init?: AnyRecord) {} };

const execAsync = promisify(exec);

export async function pandocRoutes(fastify: FastifyInstance) {
  // POST /api/pandoc/convert
  fastify.post('/convert', async (request, reply) => {
    const email = request.userEmail;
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

  // POST /api/pandoc/pdf-to-text
  fastify.post('/pdf-to-text', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const file = await request.file();
    if (!file) {
      return reply.code(400).send({ code: -1, data: null, message: 'No PDF file provided' });
    }

    try {
      // Read file as Uint8Array
      const chunks: Uint8Array[] = [];
      for await (const chunk of file.file) {
        chunks.push(chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk));
      }
      const totalLength = chunks.reduce((sum, c) => sum + c.length, 0);
      const data = new Uint8Array(totalLength);
      let offset = 0;
      for (const chunk of chunks) {
        data.set(chunk, offset);
        offset += chunk.length;
      }

      // Parse PDF using pdfjs-dist (native ESM import via Function wrapper)
      const pdfjsLib = await _esmImport('pdfjs-dist/legacy/build/pdf.mjs');
      const doc = await pdfjsLib.getDocument({ data }).promise;
      const textPages: string[] = [];

      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const textContent = await page.getTextContent();
        const items = textContent.items as Array<{ str: string }>;
        const pageText = items.map((item) => item.str).join(' ');
        textPages.push(pageText);
      }

      await doc.destroy();

      return { code: 0, data: null, text: textPages.join('\n') };
    } catch (error: unknown) {
      console.error('PDF parsing error:', error);
      const message = error instanceof Error ? error.message : 'Failed to parse PDF';
      return reply.code(500).send({
        code: -1,
        data: null,
        message,
      });
    }
  });
}