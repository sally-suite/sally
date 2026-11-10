import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import fs from 'fs/promises';
import path from 'path';
import { resolveProjectRoot } from '../utils/project-root';
import { resolveProjectPath, validateRealPathWithinProject } from '../utils/file-utils';
import { isWorkspaceInlineHtml, workspaceMimeType } from '../utils/workspace-mime';
import { resolveRequestUser } from '../plugins/auth';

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
  reply: FastifyReply,
  root: string,
  filePath: string,
): Promise<FastifyReply> {
  const resolvedPath = resolveProjectPath(root, filePath);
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
  return reply
    .header('Content-Type', mime)
    .header('Content-Length', buffer.length)
    .header('Content-Disposition', disposition)
    .header('X-Content-Type-Options', 'nosniff')
    .header('Cache-Control', 'private, max-age=0, must-revalidate')
    .send(buffer);
}

/**
 * Static file access to a project directory: `/workspace/:projectId/*`.
 * Lets the client preview an HTML file together with its relative assets
 * (css/js/images) as a static site, mirroring the enterprise server route.
 * Auth mirrors the global hook (Sally license → enterprise session) and
 * project ownership is enforced via resolveProjectRoot.
 */
export async function workspaceRoutes(fastify: FastifyInstance) {
  fastify.get('/workspace/:projectId/*', async (request: FastifyRequest, reply: FastifyReply) => {
    const user = await resolveRequestUser();
    if (!user || !user.email) {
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
      root = await resolveProjectRoot(projectId, user.email);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ error: err.message || 'Failed to resolve project' });
    }

    return sendWorkspaceFile(reply, root, filePath);
  });
}
