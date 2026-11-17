import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { resolveRequestUser } from '../plugins/auth';
import {
  clearEnterpriseSession,
  getEnterpriseSession,
  verifyEnterpriseSession,
} from '../service/enterprise-auth';

function decodeWorkspaceFilePath(raw: string): string {
  const segments = raw.split('/').filter((s) => s.length > 0);
  return segments
    .map((seg) => {
      try {
        return decodeURIComponent(seg);
      } catch {
        return seg;
      }
    })
    .join('/');
}

function encodeWorkspaceFilePath(filePath: string): string {
  const normalized = filePath.replace(/^\/+/, '').split('/').filter(Boolean);
  return normalized.map((seg) => encodeURIComponent(seg)).join('/');
}

/**
 * Proxy enterprise `/workspace/:projectId/*` through the local desk server so the
 * SPA iframe stays same-origin. Uses the server-side enterprise session JWT
 * (Authorization header) instead of fragile `?token=` in the iframe URL.
 */
export async function workspaceRemoteRoutes(fastify: FastifyInstance) {
  fastify.get('/workspace-remote/:projectId/*', async (request: FastifyRequest, reply: FastifyReply) => {
    const user = await resolveRequestUser();
    if (!user?.email) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }

    let session = await getEnterpriseSession();
    if (!session?.url || !session?.token) {
      return reply.code(401).send({
        error: 'No enterprise session — sign in under Settings → Remote server',
      });
    }

    const verified = await verifyEnterpriseSession();
    if (!verified) {
      await clearEnterpriseSession();
      return reply.code(401).send({
        error: 'Enterprise session expired — sign in again under Settings → Remote server',
      });
    }

    const projectId = Number((request.params as { projectId?: string }).projectId);
    const wildcard = (request.params as { '*'?: string })['*'] ?? '';
    const filePath = decodeWorkspaceFilePath(wildcard);

    if (!Number.isFinite(projectId) || projectId < 0 || !filePath || filePath.includes('..')) {
      return reply.code(400).send({ error: 'Invalid project or file path' });
    }

    const encoded = encodeWorkspaceFilePath(filePath);
    const base = session.url.replace(/\/+$/, '');
    const parentOrigin = (request.query as { parentOrigin?: string } | undefined)?.parentOrigin;
    const qs = parentOrigin ? `?parentOrigin=${encodeURIComponent(parentOrigin)}` : '';
    const remoteUrl = `${base}/workspace/${projectId}/${encoded}${qs}`;

    let upstream: Response;
    try {
      upstream = await fetch(remoteUrl, {
        headers: {
          Authorization: `Bearer ${session.token}`,
          Accept: '*/*',
        },
        signal: AbortSignal.timeout(60_000),
      });
    } catch (err: any) {
      return reply.code(502).send({
        error: `Failed to reach enterprise server: ${err?.message || 'network error'}`,
      });
    }

    if (!upstream.ok) {
      const text = await upstream.text().catch(() => '');
      return reply
        .code(upstream.status)
        .type(upstream.headers.get('content-type') || 'text/plain')
        .send(text || upstream.statusText);
    }

    const buffer = Buffer.from(await upstream.arrayBuffer());
    const contentType = upstream.headers.get('content-type');
    const disposition = upstream.headers.get('content-disposition');
    const cacheControl = upstream.headers.get('cache-control');

    if (contentType) reply.header('Content-Type', contentType);
    if (disposition) reply.header('Content-Disposition', disposition);
    if (cacheControl) reply.header('Cache-Control', cacheControl);
    reply.header('Content-Length', buffer.length);
    reply.header('X-Content-Type-Options', 'nosniff');

    return reply.send(buffer);
  });
}