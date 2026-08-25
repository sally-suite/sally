import { FastifyInstance } from 'fastify';
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import path from 'path';
import JSZip from 'jszip';

/**
 * Locate the OnlyOffice plugin source directory (contains `index.html`,
 * `config.json`, `assets/`, `resources/`, `scripts/`, etc.).
 *
 * `__dirname` differs between dev (src/routes) and the esbuild bundle
 * (dist/bundle.js), so probe several candidates and pick the one that exists.
 */
function resolveDocChatDir(): string {
  const candidates = [
    // Bundle: dist/bundle.js -> ../public = server/public
    path.resolve(__dirname, '../public/only-chat/doc-chat'),
    // Dev via tsx: src/routes/onlyoffice-addin.ts -> ../../public = server/public
    path.resolve(__dirname, '../../public/only-chat/doc-chat'),
    // Process started from server/ root
    path.resolve(process.cwd(), 'public/only-chat/doc-chat'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[0];
}

const DOC_CHAT_DIR = resolveDocChatDir();

/** Placeholder replaced inside built assets (e.g. index.html). */
const SERVER_URL_PLACEHOLDER = '{SERVER_URL}';

/**
 * Recursively collect every file under `dir`.
 * Returns relative paths (POSIX) used as the zip entry names, so the archive
 * contains the plugin files directly at the root (no extra wrapper folder).
 */
function walkFiles(dir: string): string[] {
  const results: string[] = [];
  const entries = readdirSync(dir);
  for (const entry of entries) {
    const full = path.join(dir, entry);
    const rel = path.relative(DOC_CHAT_DIR, full).split(path.sep).join('/');
    if (statSync(full).isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(rel);
    }
  }
  return results;
}

/**
 * Build the plugin zip in memory, replacing the SERVER_URL placeholder in any
 * text asset (e.g. index.html) with the caller-provided domain.
 */
async function buildPluginZip(serverUrl: string): Promise<Buffer> {
  if (!existsSync(DOC_CHAT_DIR)) {
    throw new Error(`Plugin directory not found: ${DOC_CHAT_DIR}`);
  }

  const zip = new JSZip();
  const files = walkFiles(DOC_CHAT_DIR);

  for (const rel of files) {
    const full = path.join(DOC_CHAT_DIR, rel);
    let content: Buffer | string = readFileSync(full);

    // Replace the server URL placeholder in text files so the downloaded
    // package points to the accurate site domain.
    if (content.includes(SERVER_URL_PLACEHOLDER)) {
      content = content.toString('utf-8').replaceAll(SERVER_URL_PLACEHOLDER, serverUrl);
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    zip.file(rel, content as any);
  }

  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

export async function onlyofficeAddinRoutes(fastify: FastifyInstance) {
  // GET /api/onlyoffice-addin/download?domain=<site-url>[&ext=plugin]
  //   Packages all files under public/only-chat/doc-chat into a zip (files at
  //   the archive root) and replaces <%= SERVER_URL %> with the given domain.
  //   `ext` controls the download extension: `.zip` (default) or `.plugin`.
  fastify.get('/onlyoffice-addin/download', async (request, reply) => {
    const { domain, ext } = request.query as { domain?: string; ext?: string };

    // User-modifiable domain; fall back to the current request host so the
    // packaged file always contains an accurate site URL.
    const serverUrl = (domain || `http://${request.headers.host}`)
      .trim()
      .replace(/\/+$/, '');

    if (!/^https?:\/\//i.test(serverUrl)) {
      return reply.code(400).send({
        code: -1,
        data: null,
        message: `Invalid domain: ${serverUrl}`,
      });
    }

    // OnlyOffice plugin packages are zips with a `.plugin` extension. Only
    // allow known extensions to avoid arbitrary filename injection.
    const filename = ext === 'plugin' ? 'doc-chat.plugin' : 'doc-chat.zip';

    try {
      const buffer = await buildPluginZip(serverUrl);
      reply
        .header('Content-Type', 'application/zip')
        .header('Content-Disposition', `attachment; filename="${filename}"`)
        .header('Content-Length', buffer.length.toString())
        .send(buffer);
    } catch (err: any) {
      return reply.code(500).send({
        code: -1,
        data: null,
        message: err.message || 'Failed to package OnlyOffice plugin',
      });
    }
  });
}
