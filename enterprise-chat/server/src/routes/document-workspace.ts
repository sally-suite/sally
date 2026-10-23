import { FastifyInstance } from 'fastify';
import fs from 'fs/promises';
import path from 'path';
import {
  resolveProjectRootForUser,
  resolveSandboxPath,
} from '../utils/sandbox';
import {
  assertProjectAccess,
  canEditProjectFiles,
} from '../service/project-access';
import { validateRealPathWithinProject } from '../utils/file-utils';
import { documentDocType, isOnlyOfficeEditable } from '../utils/onlyoffice-doc';
import {
  getDocumentPresence,
  releaseDocumentSession,
  touchDocumentSession,
} from '../service/document-presence';
import { releaseAllLeasesForSession } from '../service/document-lease';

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
    let accessRole = 'owner';
    try {
      const access = await assertProjectAccess(projectId, email, 'viewer');
      accessRole = access.role;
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
    const ooEditable = isOnlyOfficeEditable(filePath);
    const canEdit = ooEditable && canEditProjectFiles(accessRole as 'owner' | 'editor' | 'viewer');
    return {
      code: 0,
      data: {
        projectId,
        filePath,
        name,
        canView: true,
        canEdit,
        docType: documentDocType(filePath),
        accessRole,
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

    let counts: { sessionCount: number; uniqueEditors: number };
    if (action === 'leave') {
      counts = releaseDocumentSession(Number(projectId), filePath, sessionId);
      releaseAllLeasesForSession(sessionId);
    } else {
      counts = touchDocumentSession(Number(projectId), filePath, sessionId, email);
    }
    const state = counts.sessionCount > 0 ? 'ONLINE_EDITING' : 'IDLE';
    return {
      code: 0,
      data: {
        onlineCount: counts.uniqueEditors,
        sessionCount: counts.sessionCount,
        uniqueEditors: counts.uniqueEditors,
        state,
      },
      message: 'ok',
    };
  });
}
