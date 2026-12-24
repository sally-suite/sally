import { FastifyInstance } from 'fastify';
import * as os from 'os';
import * as path from 'path';
import {
  searchSkillhub,
  installSkillhubSkill,
  resolveDefaultSkillsDir,
  type SkillProgress,
} from '../service/skillhub-core';

interface SkillSearchRequest {
  keyword: string;
}

interface SkillInstallRequest {
  slug: string;
  dir?: string;
}

type SseProgressData = SkillProgress;


// ── Route registration ──
export async function skillhubRoutes(fastify: FastifyInstance) {
  // ── POST /api/skillhub/search ──────────────────────────────
  fastify.post('/search', async (request, reply) => {
    const email = request.userEmail as string | undefined;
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

    try {
      const result = await searchSkillhub(query);
      return { code: 0, data: result, message: '' };
    } catch {
      return reply.code(502).send({
        code: 502,
        data: null,
        message: 'Search service unavailable. Please try again later.',
      });
    }
  });

  // ── POST /api/skillhub/install ─────────────────────────────
  fastify.post('/install', async (request, reply) => {
    const email = request.userEmail as string | undefined;
    if (!email) {
      return reply
        .code(401)
        .send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const { slug } = (request.body || {}) as SkillInstallRequest;
    if (!slug || typeof slug !== 'string' || !slug.trim()) {
      return reply.code(400).send({
        code: 400,
        data: null,
        message: "Missing or invalid 'slug' parameter",
      });
    }

    const cleanSlug = slug.trim();
    resolveDefaultSkillsDir(); // ensure the skills dir exists

    // SSE response
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });

    const push = (type: string, data: SseProgressData) => {
      const line = JSON.stringify({ type, data }) + '\n';
      reply.raw.write(line);
    };

    try {
      // installSkillhubSkill resolves the download URL (with COS fallback),
      // downloads, extracts and flattens into resolveDefaultSkillsDir()/slug.
      // The hintDir from the frontend is kept for backward compatibility of the
      // progress target message only — the install always lands in the default
      // skills dir so route and siege see the same files.
      resolveDefaultSkillsDir();
      const { targetDir } = await installSkillhubSkill(cleanSlug, (p) => push('progress', p));
      void targetDir;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      push('error', {
        message: `Install failed: ${errMsg}`,
      });
    } finally {
      reply.raw.end();
    }
  });

  // ── GET /api/skillhub/health ───────────────────────────────
  fastify.get('/health', async () => ({
    code: 0,
    data: { status: 'ok' },
    message: '',
  }));
}