import { FastifyInstance } from 'fastify';
import fs from 'fs/promises';
import path from 'path';
import {
  resolveProjectRootForUser,
  resolveSandboxPath,
} from '../utils/sandbox';
import { validateRealPathWithinProject } from '../utils/file-utils';
import { isOnlyOfficeEditable } from '../utils/onlyoffice-doc';
import {
  getDocumentPresence,
  releaseDocumentSession,
  touchDocumentSession,
} from '../service/document-presence';

export async function documentWorkspaceRoutes(fastify: FastifyInstance) {
  // GET /api/document/resolve?projectId=&filePath=
  fastify.get('/resolve', async (request, reply) => {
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

    let root: string;
    try {
      root = await resolveProjectRootForUser(projectId, email);
    } catch (err: any) {
      const code = err?.statusCode === 403 ? 403 : 404;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Project not found' });
    }

    const resolvedPath = resolveSandboxPath(root, filePath);
    try {
      const safePath = validateRealPathWithinProject(root, resolvedPath);
      const stat = await fs.stat(safePath);
      if (!stat.isFile()) {
        return reply.code(400).send({ code: 400, data: null, message: 'Not a file' });
      }
    } catch {
      return reply.code(404).send({ code: 404, data: null, message: 'File not found' });
    }

    const name = path.basename(filePath);
    const editable = isOnlyOfficeEditable(filePath);
    return {
      code: 0,
      data: {
        projectId,
        filePath,
        name,
        canView: true,
        canEdit: editable,
      },
      message: 'ok',
    };
  });

  // GET /api/document/status?projectId=&filePath=
  fastify.get('/status', async (request, reply) => {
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

    const presence = getDocumentPresence(projectId, filePath);
    return {
      code: 0,
      data: {
        projectId,
        filePath,
        ...presence,
      },
      message: 'ok',
    };
  });

  // POST /api/document/presence — { projectId, filePath, sessionId, action: join|leave|heartbeat }
  fastify.post('/presence', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const body = request.body as {
      projectId?: number;
      filePath?: string;
      sessionId?: string;
      action?: 'join' | 'leave' | 'heartbeat';
    };
    const { projectId, filePath, sessionId, action = 'heartbeat' } = body;
    if (
      projectId === undefined ||
      projectId === null ||
      !filePath ||
      !sessionId
    ) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing fields' });
    }

    // Ensure user can access file before counting presence
    try {
      const root = await resolveProjectRootForUser(Number(projectId), email);
      const resolvedPath = resolveSandboxPath(root, filePath);
      const safePath = validateRealPathWithinProject(root, resolvedPath);
      await fs.stat(safePath);
    } catch {
      return reply.code(403).send({ code: 403, data: null, message: 'Forbidden' });
    }

    let onlineCount: number;
    if (action === 'leave') {
      onlineCount = releaseDocumentSession(Number(projectId), filePath, sessionId);
    } else {
      onlineCount = touchDocumentSession(Number(projectId), filePath, sessionId);
    }
    const state = onlineCount > 0 ? 'ONLINE_EDITING' : 'IDLE';
    return {
      code: 0,
      data: { onlineCount, state },
      message: 'ok',
    };
  });
}
