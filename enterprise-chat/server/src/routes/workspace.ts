import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import fs from 'fs/promises';
import { createReadStream } from 'fs';
import path from 'path';
import { authenticateRequest } from '../utils/authenticate-request';
import { validateRealPathWithinProject } from '../utils/file-utils';
import { resolveProjectRootForUser, resolveSandboxPath } from '../utils/sandbox';
import { isWorkspaceInlineHtml, workspaceMimeType } from '../utils/workspace-mime';
import { isWorkspacePathAllowedForShare } from '../utils/workspace-share-path';
import {
  assertDocumentFileCapabilities,
  getShareLinkByToken,
  resolveDocumentSandboxRoot,
} from '../service/document-share';
import {
  injectHtmlWorkspaceBridge,
  persistWorkspaceAuthCookie,
} from '../utils/workspace-html-bridge';

function decodeWorkspaceFilePath(raw: string): string {
  const segments = raw.split('/').filter((s) => s.length > 0);
  return segments.map((seg) => {
    try {
      return decodeURIComponent(seg);
    } catch {
      return seg;
    }
  }).join('/');
}

/** Single bytes range; multi-range or malformed headers fall back to the full body (200). */
function parseSingleRange(header: string | undefined, size: number): { start: number; end: number } | null {
  if (!header || !header.startsWith('bytes=') || header.includes(',')) return null;
  const spec = header.slice(6).trim();
  const dash = spec.indexOf('-');
  if (dash < 0) return null;
  const startRaw = spec.slice(0, dash);
  const endRaw = spec.slice(dash + 1);
  if (startRaw === '') {
    const suffix = Number(endRaw);
    if (!Number.isInteger(suffix) || suffix <= 0) return null;
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(startRaw);
  const end = endRaw === '' ? size - 1 : Number(endRaw);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= size || end < start) return null;
  return { start, end: Math.min(end, size - 1) };
}

async function sendWorkspaceFile(
  request: FastifyRequest,
  reply: FastifyReply,
  root: string,
  filePath: string,
): Promise<FastifyReply> {
  const resolvedPath = resolveSandboxPath(root, filePath);
  const safePath = validateRealPathWithinProject(root, resolvedPath);

  let stat;
  try {
    stat = await fs.stat(safePath);
  } catch {
    return reply.code(404).send({ error: 'Not found' });
  }
  if (stat.isDirectory()) {
    return reply.code(404).send({ error: 'Not found' });
  }

  const mime = workspaceMimeType(filePath);
  const filename = path.basename(filePath);
  const disposition = isWorkspaceInlineHtml(mime)
    ? 'inline'
    : `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`;
  const etag = `W/"${stat.size}-${Math.round(stat.mtimeMs)}"`;

  reply
    .header('Content-Type', mime)
    .header('Content-Disposition', disposition)
    .header('X-Content-Type-Options', 'nosniff')
    .header('Cache-Control', 'private, max-age=0, must-revalidate')
    .header('ETag', etag);

  const ifNoneMatch = request.headers['if-none-match'];
  const rangeHeader = request.headers.range;
  // Range clients (PDF.js progressive load) must receive bytes; a 304 on a ranged
  // request leaves them with no body and breaks preview after cache revalidation.
  if (
    !rangeHeader &&
    ifNoneMatch &&
    (ifNoneMatch === '*' || ifNoneMatch.split(',').some((v) => v.trim() === etag))
  ) {
    return reply.code(304).send();
  }

  // HTML needs whole-text bridge injection, so it stays buffered.
  if (isWorkspaceInlineHtml(mime)) {
    const buffer = await fs.readFile(safePath);
    const parentOrigin = (request.query as { parentOrigin?: string } | undefined)?.parentOrigin;
    const body = injectHtmlWorkspaceBridge(buffer.toString('utf-8'), parentOrigin);
    return reply.header('Content-Length', Buffer.byteLength(body, 'utf-8')).send(body);
  }

  reply.header('Accept-Ranges', 'bytes');
  const range = parseSingleRange(request.headers.range, stat.size);
  if (range) {
    reply
      .code(206)
      .header('Content-Range', `bytes ${range.start}-${range.end}/${stat.size}`)
      .header('Content-Length', range.end - range.start + 1);
  } else {
    reply.header('Content-Length', stat.size);
  }
  const stream = createReadStream(safePath, range ? { start: range.start, end: range.end } : undefined);
  stream.on('error', () => reply.raw.destroy());
  return reply.send(stream);
}

export async function workspaceRoutes(fastify: FastifyInstance) {
  // Document share guests (logged in) — register before /workspace/:projectId/*
  fastify.get('/workspace/s/:shareToken/*', async (request: FastifyRequest, reply: FastifyReply) => {
    const ok = await authenticateRequest(request, reply, fastify);
    if (!ok) return;
    persistWorkspaceAuthCookie(request, reply);

    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }

    const shareToken = String((request.params as { shareToken?: string }).shareToken || '').trim();
    const wildcard = (request.params as { '*'?: string })['*'] ?? '';
    const requestedPath = decodeWorkspaceFilePath(wildcard);

    if (!shareToken || !requestedPath || requestedPath.includes('..')) {
      return reply.code(400).send({ error: 'Invalid share link or path' });
    }

    const link = await getShareLinkByToken(shareToken);
    if (!link) {
      return reply.code(404).send({ error: 'Not found' });
    }

    if (!isWorkspacePathAllowedForShare(link.filePath, requestedPath)) {
      return reply.code(404).send({ error: 'Not found' });
    }

    try {
      await assertDocumentFileCapabilities(
        link.projectId,
        link.filePath,
        email,
        'view',
        shareToken,
      );
    } catch (err: any) {
      const code = err?.statusCode === 403 ? 403 : 404;
      return reply.code(code).send({ error: err?.message || 'Not found' });
    }

    let root: string;
    try {
      root = await resolveDocumentSandboxRoot(link.projectId, email, shareToken);
    } catch (err: any) {
      return reply.code(err?.statusCode || 500).send({ error: err?.message || 'Failed to resolve project' });
    }

    return sendWorkspaceFile(request, reply, root, requestedPath);
  });

  fastify.get('/workspace/:projectId/*', async (request: FastifyRequest, reply: FastifyReply) => {
    const ok = await authenticateRequest(request, reply, fastify);
    if (!ok) return;
    persistWorkspaceAuthCookie(request, reply);

    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }

    const projectId = Number((request.params as { projectId?: string }).projectId);
    const wildcard = (request.params as { '*'?: string })['*'] ?? '';
    const filePath = decodeWorkspaceFilePath(wildcard);

    if (!Number.isFinite(projectId) || projectId < 0 || !filePath) {
      return reply.code(400).send({ error: 'Invalid project or file path' });
    }
    if (filePath.includes('..')) {
      return reply.code(400).send({ error: 'Invalid path' });
    }

    let root: string;
    try {
      root = await resolveProjectRootForUser(projectId, email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ error: err.message || 'Failed to resolve project' });
    }

    return sendWorkspaceFile(request, reply, root, filePath);
  });
}
