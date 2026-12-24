import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import fs from 'fs/promises';
import { createReadStream } from 'fs';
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
  const etag = `W/"${stat.size}-${Math.round(stat.mtimeMs)}"`;

  reply
    .header('Content-Type', mime)
    .header('Content-Disposition', disposition)
    .header('X-Content-Type-Options', 'nosniff')
    .header('Cache-Control', 'private, max-age=0, must-revalidate')
    .header('ETag', etag);

  const ifNoneMatch = request.headers['if-none-match'];
  const rangeHeader = request.headers.range;
  if (
    !rangeHeader &&
    ifNoneMatch &&
    (ifNoneMatch === '*' || ifNoneMatch.split(',').some((v) => v.trim() === etag))
  ) {
    return reply.code(304).send();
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
      root = await resolveProjectRoot(projectId);
    } catch (err: any) {
      return reply.code(err.statusCode || 500).send({ error: err.message || 'Failed to resolve project' });
    }

    return sendWorkspaceFile(request, reply, root, filePath);
  });
}
