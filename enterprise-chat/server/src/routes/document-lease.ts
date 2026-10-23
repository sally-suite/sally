import { FastifyInstance } from 'fastify';
import fs from 'fs/promises';
import {
  resolveProjectRootForUser,
  resolveSandboxPath,
} from '../utils/sandbox';
import { validateRealPathWithinProject } from '../utils/file-utils';
import {
  acquireDocumentLease,
  listDocumentLeases,
  releaseDocumentLease,
  DocumentLeaseScope,
} from '../service/document-lease';

async function assertDocumentFileAccess(
  projectId: number,
  filePath: string,
  email: string,
): Promise<void> {
  const root = await resolveProjectRootForUser(projectId, email);
  const resolvedPath = resolveSandboxPath(root, filePath);
  const safePath = validateRealPathWithinProject(root, resolvedPath);
  await fs.stat(safePath);
}

export async function documentLeaseRoutes(fastify: FastifyInstance) {
  // GET /api/document/lease/list?projectId=&filePath=
  fastify.get('/lease/list', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId: rawPid, filePath: rawPath } = request.query as {
      projectId?: string;
      filePath?: string;
    };
    const projectId = rawPid !== undefined && rawPid !== '' ? Number(rawPid) : NaN;
    const filePath = (rawPath || '').trim();
    if (!Number.isFinite(projectId) || !filePath) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    }
    try {
      await assertDocumentFileAccess(projectId, filePath, email);
    } catch {
      return reply.code(403).send({ code: 403, data: null, message: 'Forbidden' });
    }
    const leases = listDocumentLeases(projectId, filePath);
    return { code: 0, data: { leases }, message: 'ok' };
  });

  // POST /api/document/lease/acquire
  fastify.post('/lease/acquire', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const body = request.body as {
      projectId?: number;
      filePath?: string;
      sessionId?: string;
      scope?: DocumentLeaseScope;
    };
    const projectId = body.projectId !== undefined ? Number(body.projectId) : NaN;
    const filePath = (body.filePath || '').trim();
    const sessionId = (body.sessionId || '').trim();
    const scope = body.scope;
    if (!Number.isFinite(projectId) || !filePath || !sessionId || !scope) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing fields' });
    }
    try {
      await assertDocumentFileAccess(projectId, filePath, email);
    } catch {
      return reply.code(403).send({ code: 403, data: null, message: 'Forbidden' });
    }
    const result = acquireDocumentLease({
      projectId,
      filePath,
      sessionId,
      email,
      scope,
    });
    if (!result.ok) {
      return reply.code(409).send({
        code: 409,
        data: { conflict: result.conflict },
        message: 'Scope is locked by another editor session',
      });
    }
    return { code: 0, data: result.lease, message: 'ok' };
  });

  // POST /api/document/lease/release
  fastify.post('/lease/release', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const body = request.body as {
      projectId?: number;
      filePath?: string;
      sessionId?: string;
      scope?: DocumentLeaseScope;
    };
    const projectId = body.projectId !== undefined ? Number(body.projectId) : NaN;
    const filePath = (body.filePath || '').trim();
    const sessionId = (body.sessionId || '').trim();
    if (!Number.isFinite(projectId) || !filePath || !sessionId) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing fields' });
    }
    try {
      await assertDocumentFileAccess(projectId, filePath, email);
    } catch {
      return reply.code(403).send({ code: 403, data: null, message: 'Forbidden' });
    }
    const removed = releaseDocumentLease({
      projectId,
      filePath,
      sessionId,
      scope: body.scope,
    });
    return { code: 0, data: { removed }, message: 'ok' };
  });
}
