import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import fs from 'fs/promises';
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

  const buffer = await fs.readFile(safePath);
  let body: Buffer | string = buffer;
  if (isWorkspaceInlineHtml(mime)) {
    const parentOrigin = (request.query as { parentOrigin?: string } | undefined)?.parentOrigin;
    body = injectHtmlWorkspaceBridge(buffer.toString('utf-8'), parentOrigin);
  }
  const bytes = typeof body === 'string' ? Buffer.byteLength(body, 'utf-8') : body.length;
  return reply
    .header('Content-Type', mime)
    .header('Content-Length', bytes)
    .header('Content-Disposition', disposition)
    .header('X-Content-Type-Options', 'nosniff')
    .header('Cache-Control', 'private, max-age=0, must-revalidate')
    .send(body);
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
