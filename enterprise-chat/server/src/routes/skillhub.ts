import { FastifyInstance } from 'fastify';
import * as https from 'https';
import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { pipeline } from 'stream';
import JSZip from 'jszip';
import { DATA_DIR, SKILLS_DIR } from '../constants/paths';
import { buildCorsHeaders } from '../utils/cors';

// URLs from metadata.json bundled with skillhub kit
const SEARCH_API_URL = 'https://api.skillhub.cn/api/v1/search';
const PRIMARY_DOWNLOAD_TEMPLATE =
  'https://api.skillhub.cn/api/v1/download?slug={slug}';
const FALLBACK_DOWNLOAD_TEMPLATE =
  'https://skillhub-1388575217.cos.ap-guangzhou.myqcloud.com/skills/{slug}.zip';
const SKILLS_INDEX_URL =
  'https://skillhub-1388575217.cos.ap-guangzhou.myqcloud.com/skills.json';

// ── in-memory cache for skills index ──
let cachedIndex: SkillIndexEntry[] | null = null;
let cachedIndexTimestamp = 0;
const INDEX_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

interface SkillIndexEntry {
  slug: string;
  name: string;
  description: string;
  version: string;
  source: string;
  download_url?: string;
}

interface SkillSearchRequest {
  keyword: string;
}

interface SkillInstallRequest {
  slug: string;
  dir?: string;
}

interface SseProgressData {
  step?: string;
  slug?: string;
  target?: string;
  message?: string;
}

interface SkillSearchResponse {
  query: string;
  count: number;
  results: SkillIndexEntry[];
  warnings: string[];
}

// ── Utility: HTTPS GET with redirect support, returns raw body ──
function httpGet(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    client
      .get(url, { timeout: 30000 }, (res) => {
        // Follow redirects
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          return resolve(httpGet(res.headers.location));
        }
        if (res.statusCode && res.statusCode >= 400) {
          return reject(
            new Error(`HTTP ${res.statusCode} from ${url}`)
          );
        }
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () =>
          resolve(Buffer.concat(chunks).toString('utf-8')),
        );
        res.on('error', reject);
      })
      .on('error', reject)
      .on('timeout', () => {
        reject(new Error('Request timeout'));
      });
  });
}

// ── Utility: download file to disk ──
function downloadFile(url: string, destPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    client
      .get(url, { timeout: 60000 }, (res) => {
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          return resolve(downloadFile(res.headers.location, destPath));
        }
        if (res.statusCode && res.statusCode >= 400) {
          return reject(
            new Error(`HTTP ${res.statusCode} from ${url}`),
          );
        }
        const fileStream = fs.createWriteStream(destPath);
        pipeline(res, fileStream, (err) => {
          if (err) reject(err);
          else resolve();
        });
      })
      .on('error', reject)
      .on('timeout', () => {
        reject(new Error('Download timeout'));
      });
  });
}

// ── Utility: resolve skills dir ──
function resolveDefaultSkillsDir(): string {
  if (fs.existsSync(SKILLS_DIR)) {
    return SKILLS_DIR;
  }
  fs.mkdirSync(SKILLS_DIR, { recursive: true });
  return SKILLS_DIR;
}

// ── Utility: fetch skills index from COS ──
async function getSkillsIndex(): Promise<SkillIndexEntry[]> {
  const now = Date.now();
  if (cachedIndex && now - cachedIndexTimestamp < INDEX_CACHE_TTL) {
    return cachedIndex;
  }
  try {
    const raw = await httpGet(SKILLS_INDEX_URL);
    const data = JSON.parse(raw);
    // Support both { skills: [...] } array wrapper and raw array
    const entries: SkillIndexEntry[] = Array.isArray(data)
      ? data
      : data.skills || data.results || [];
    cachedIndex = entries;
    cachedIndexTimestamp = now;
    return entries;
  } catch {
    // Return stale cache if available; otherwise empty
    return cachedIndex || [];
  }
}

// ── Utility: extract zip archive (pure Node.js, no external unzip needed) ──
async function extractZip(
  zipPath: string,
  destDir: string,
  onProgress?: (msg: string) => void,
): Promise<void> {
  fs.mkdirSync(destDir, { recursive: true });

  const zipData = fs.readFileSync(zipPath);
  const zip = await JSZip.loadAsync(new Uint8Array(zipData));
  const files = Object.keys(zip.files).filter(
    (name) => !name.startsWith('__MACOSX/') && !name.endsWith('/'),
  );

  onProgress?.(`Extracting ${files.length} files...`);

  for (const filePath of files) {
    const entry = zip.files[filePath];
    if (!entry) continue;
    const fullPath = path.join(destDir, filePath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    const content = await entry.async('nodebuffer');
    fs.writeFileSync(fullPath, content);
  }

  // Flatten: if the zip content is entirely inside a single top-level dir,
  // move its contents up one level so the skill ends up at destDir/ directly.
  const entries = fs.readdirSync(destDir).filter((n) => n !== '__MACOSX');
  if (entries.length === 1) {
    const single = path.join(destDir, entries[0]);
    if (fs.statSync(single).isDirectory()) {
      const tmpDir = path.join(destDir, '.__tmp_flatten');
      fs.renameSync(single, tmpDir);
      const inner = fs.readdirSync(tmpDir);
      for (const name of inner) {
        fs.renameSync(path.join(tmpDir, name), path.join(destDir, name));
      }
      fs.rmdirSync(tmpDir);
    }
  }

  // Remove macOS metadata dirs
  const macosDir = path.join(destDir, '__MACOSX');
  if (fs.existsSync(macosDir)) {
    fs.rmSync(macosDir, { recursive: true, force: true });
  }
}

// ── Route registration ──
export async function skillhubRoutes(fastify: FastifyInstance) {
  // ── POST /api/skillhub/search ──────────────────────────────
  fastify.post('/search', async (request, reply) => {
    const email = (request as Record<string, unknown>).userEmail as string | undefined;
    if (!email) {
      return reply
        .code(401)
        .send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const { keyword } = (request.body || {}) as SkillSearchRequest;
    if (!keyword || typeof keyword !== 'string' || !keyword.trim()) {
      return reply.code(400).send({
        code: 400,
        data: null,
        message: "Missing or invalid 'keyword' parameter",
      });
    }

    const query = keyword.trim();

    // Strategy 1: call the search API
    try {
      const searchUrl = `${SEARCH_API_URL}?q=${encodeURIComponent(query)}`;
      const raw = await httpGet(searchUrl);
      const parsed = JSON.parse(raw);
      // Normalize to expected response shape
      const result: SkillSearchResponse = {
        query,
        count: parsed.count ?? parsed.results?.length ?? 0,
        results: parsed.results ?? (Array.isArray(parsed) ? parsed : []),
        warnings: parsed.warnings ?? [],
      };
      return { code: 0, data: result, message: '' };
    } catch {
      // Strategy 2: fall back to local index search
      try {
        const index = await getSkillsIndex();
        const lower = query.toLowerCase();
        const results = index
          .filter(
            (entry) =>
              entry.name?.toLowerCase().includes(lower) ||
              entry.description?.toLowerCase().includes(lower) ||
              entry.slug?.toLowerCase().includes(lower),
          )
          .slice(0, 50);
        const fallbackResult: SkillSearchResponse = {
          query,
          count: results.length,
          results,
          warnings: ['Search API unavailable; results from cached index.'],
        };
        return { code: 0, data: fallbackResult, message: '' };
      } catch {
        return reply.code(502).send({
          code: 502,
          data: null,
          message: 'Search service unavailable. Please try again later.',
        });
      }
    }
  });

  // ── POST /api/skillhub/install ─────────────────────────────
  fastify.post('/install', async (request, reply) => {
    const email = (request as Record<string, unknown>).userEmail as string | undefined;
    if (!email) {
      return reply
        .code(401)
        .send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const { slug, dir: hintDir } = (request.body || {}) as SkillInstallRequest;
    if (!slug || typeof slug !== 'string' || !slug.trim()) {
      return reply.code(400).send({
        code: 400,
        data: null,
        message: "Missing or invalid 'slug' parameter",
      });
    }

    const cleanSlug = slug.trim();
    let resolvedBase: string;
    if (hintDir) {
      // Frontend sends dir relative to the data dir (e.g. "skills" or "/skills").
      // Legacy desktop clients still send '.Sally/skills' (home-relative on the
      // desktop app). On the server the skills directory is shared across all
      // users, so normalize that hint to SKILLS_DIR instead of creating a
      // nested DATA_DIR/.Sally/skills.
      const cleaned = hintDir.replace(/^\//, '');
      if (cleaned === 'skills' || cleaned === path.join('.Sally', 'skills')) {
        resolvedBase = SKILLS_DIR;
      } else {
        resolvedBase = path.join(DATA_DIR, cleaned);
      }
    } else {
      resolvedBase = resolveDefaultSkillsDir();
    }
    const targetDir = path.join(resolvedBase, cleanSlug);

    // SSE response
    // reply.raw.writeHead() hijacks the reply and bypasses @fastify/cors, so
    // CORS headers must be added manually (same as /api/chat_proxy).
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      ...buildCorsHeaders(request),
    });

    const push = (type: string, data: SseProgressData) => {
      const line = JSON.stringify({ type, data }) + '\n';
      reply.raw.write(line);
    };

    const tmpDir = path.join(os.tmpdir(), `skillhub-${Date.now()}`);
    const zipPath = path.join(tmpDir, `${cleanSlug}.zip`);
    let downloadUrl = '';

    try {
      fs.mkdirSync(tmpDir, { recursive: true });

      // Resolve download URL from skills index first (may have explicit URL)
      let resolvedUrl =
        PRIMARY_DOWNLOAD_TEMPLATE.replace('{slug}', cleanSlug);
      try {
        const index = await getSkillsIndex();
        const entry = index.find(
          (e) => e.slug === cleanSlug,
        );
        if (entry?.download_url) {
          resolvedUrl = entry.download_url;
        }
      } catch {
        // use template URL
      }
      downloadUrl = resolvedUrl;

      // Step 1: download
      push('progress', {
        step: 'downloading',
        slug: cleanSlug,
        message: `Downloading ${cleanSlug}...`,
      });

      let downloadSuccess = false;
      try {
        await downloadFile(downloadUrl, zipPath);
        downloadSuccess = true;
      } catch (primaryErr: unknown) {
        const errMsg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        push('progress', {
          step: 'fallback',
          slug: cleanSlug,
          message: `Primary download failed (${errMsg}), trying fallback...`,
        });
        // Fallback to COS direct URL
        downloadUrl = FALLBACK_DOWNLOAD_TEMPLATE.replace(
          '{slug}',
          cleanSlug,
        );
        try {
          await downloadFile(downloadUrl, zipPath);
          downloadSuccess = true;
        } catch (fallbackErr: unknown) {
          const errMsg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
          push('error', {
            message: `Download failed for ${cleanSlug}: ${errMsg}`,
          });
          reply.raw.end();
          return;
        }
      }

      if (!downloadSuccess) {
        push('error', {
          message: `Failed to download ${cleanSlug} from all sources.`,
        });
        reply.raw.end();
        return;
      }

      // Step 2: extract
      push('progress', {
        step: 'extracting',
        slug: cleanSlug,
        target: targetDir,
        message: `Extracting ${cleanSlug} to ${targetDir}...`,
      });

      await extractZip(zipPath, targetDir, (msg) => {
        push('progress', { step: 'extracting', message: msg });
      });

      // Step 3: done
      push('done', {
        slug: cleanSlug,
        target: targetDir,
        message: `Skill '${cleanSlug}' installed successfully.`,
      });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      push('error', {
        message: `Install failed: ${errMsg}`,
      });
    } finally {
      // Cleanup temp files
      try {
        if (fs.existsSync(tmpDir)) {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        }
      } catch {
        // ignore cleanup errors
      }
      reply.raw.end();
    }
  });

  // ── GET /api/skillhub/health ───────────────────────────────
  fastify.get('/health', async () => ({
    code: 0,
    data: { status: 'ok', searchUrl: SEARCH_API_URL },
    message: '',
  }));
}