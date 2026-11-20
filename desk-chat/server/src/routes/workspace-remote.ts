import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { resolveRequestUser } from '../plugins/auth';
import {
  clearEnterpriseSession,
  getEnterpriseSession,
  verifyEnterpriseSession,
  verifySourceById,
} from '../service/enterprise-auth';
import { resolveSource } from '../service/sources';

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

interface WorkspaceForwardTarget {
  baseUrl: string;
  token: string;
  projectId: number;
  filePath: string;
  parentOrigin?: string;
}

/**
 * Proxy enterprise `/workspace/:projectId/*` through the local desk server so the
 * SPA iframe stays same-origin. The enterprise JWT is attached server-side here;
 * it never transits the browser or the iframe URL.
 */
async function forwardWorkspaceFile(reply: FastifyReply, target: WorkspaceForwardTarget) {
  const encoded = encodeWorkspaceFilePath(target.filePath);
  const base = target.baseUrl.replace(/\/+$/, '');
  const qs = target.parentOrigin ? `?parentOrigin=${encodeURIComponent(target.parentOrigin)}` : '';
  const remoteUrl = `${base}/workspace/${target.projectId}/${encoded}${qs}`;

  let upstream: Response;
  try {
    upstream = await fetch(remoteUrl, {
      headers: {
        Authorization: `Bearer ${target.token}`,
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
}

function parseWorkspaceRequest(request: FastifyRequest): { projectId: number; filePath: string; parentOrigin?: string } | null {
  const projectId = Number((request.params as { projectId?: string }).projectId);
  const wildcard = (request.params as { '*'?: string })['*'] ?? '';
  const filePath = decodeWorkspaceFilePath(wildcard);
  if (!Number.isFinite(projectId) || projectId < 0 || !filePath || filePath.includes('..')) {
    return null;
  }
  const parentOrigin = (request.query as { parentOrigin?: string } | undefined)?.parentOrigin;
  return { projectId, filePath, parentOrigin };
}

export async function workspaceRemoteRoutes(fastify: FastifyInstance) {
  // Multi-source: /workspace-remote/<sourceId>/<projectId>/<path>
  // The source segment (encoded `ent:<uuid>`) lets the path-scoped iframe reach
  // the RIGHT enterprise server; relative subresources inherit the prefix.
  fastify.get('/workspace-remote/:sourceId/:projectId/*', async (request: FastifyRequest, reply: FastifyReply) => {
    const user = await resolveRequestUser();
    if (!user?.email) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }

    const sourceId = decodeURIComponent((request.params as { sourceId: string }).sourceId);
    const parsed = parseWorkspaceRequest(request);
    if (!parsed) {
      return reply.code(400).send({ error: 'Invalid project or file path' });
    }

    const source = await resolveSource(sourceId);
    if (!source || source.kind !== 'enterprise' || !source.credential || !source.baseUrl) {
      return reply.code(404).send({ error: 'Unknown model source' });
    }
    const verified = await verifySourceById(sourceId);
    if (!verified) {
      return reply.code(401).send({
        error: 'Enterprise source session expired — sign in again under Settings → Remote server',
      });
    }

    return forwardWorkspaceFile(reply, {
      baseUrl: source.baseUrl,
      token: source.credential,
      ...parsed,
    });
  });

  // Legacy (projects without sourceId): proxy through the default enterprise
  // session. Kept as a fallback only — new URLs always carry the source.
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

    const parsed = parseWorkspaceRequest(request);
    if (!parsed) {
      return reply.code(400).send({ error: 'Invalid project or file path' });
    }

    return forwardWorkspaceFile(reply, {
      baseUrl: session.url,
      token: session.token,
      ...parsed,
    });
  });
}