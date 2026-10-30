import { FastifyInstance } from 'fastify';
import { documentDocType } from '../utils/onlyoffice-doc';
import {
  assertDocumentFileCapabilities,
  getShareLinkByToken,
} from '../service/document-share';
import {
  getDocumentPresence,
  listDocumentEditors,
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
    const { projectId: rawPid, filePath: rawPath, shareToken: rawShare } = request.query as {
      projectId?: string;
      filePath?: string;
      shareToken?: string;
    };
    const shareToken = (rawShare || '').trim();

    let projectId = rawPid !== undefined && rawPid !== '' ? Number(rawPid) : NaN;
    let filePath = (rawPath || '').trim();

    if (shareToken && (!Number.isFinite(projectId) || !filePath)) {
      const link = await getShareLinkByToken(shareToken);
      if (!link) {
        return reply.code(404).send({ code: 404, data: null, message: 'Share link not found' });
      }
      projectId = link.projectId;
      filePath = link.filePath;
    }

    if (!Number.isFinite(projectId) || !filePath) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    }

    try {
      const caps = await assertDocumentFileCapabilities(
        projectId,
        filePath,
        email,
        'view',
        shareToken || undefined,
      );
      return {
        code: 0,
        data: {
          projectId,
          filePath,
          name: caps.fileName,
          canView: caps.canView,
          canEdit: caps.canEdit,
          canChat: caps.canChat,
          canAgent: caps.canAgent,
          docType: documentDocType(filePath),
          accessRole: caps.projectAccessRole || caps.access,
          shareToken: caps.shareToken || shareToken || undefined,
          linkMode: caps.linkMode,
          guestAccess: caps.access,
          permissionEpoch: caps.permissionEpoch,
          storageOwnerEmail: caps.storageOwnerEmail,
        },
        message: 'ok',
      };
    } catch (err: any) {
      const code = err?.statusCode === 403 ? 403 : 404;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Not found' });
    }
  });

  // GET /api/document/status?projectId=&filePath=
  fastify.get('/status', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId: rawPid, filePath: rawPath, shareToken: rawShare } = request.query as {
      projectId?: string;
      filePath?: string;
      shareToken?: string;
    };
    const shareToken = (rawShare || '').trim();
    let projectId = rawPid !== undefined && rawPid !== '' ? Number(rawPid) : NaN;
    let filePath = (rawPath || '').trim();

    if (shareToken && (!Number.isFinite(projectId) || !filePath)) {
      const link = await getShareLinkByToken(shareToken);
      if (!link) {
        return reply.code(404).send({ code: 404, data: null, message: 'Not found' });
      }
      projectId = link.projectId;
      filePath = link.filePath;
    }

    if (!Number.isFinite(projectId) || !filePath) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    }

    try {
      await assertDocumentFileCapabilities(
        projectId,
        filePath,
        email,
        'view',
        shareToken || undefined,
      );
    } catch (err: any) {
      const code = err?.statusCode === 403 ? 403 : 404;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Not found' });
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
      shareToken?: string;
    };
    const { projectId, filePath, sessionId, action = 'heartbeat', shareToken } = body;
    if (
      projectId === undefined ||
      projectId === null ||
      !filePath ||
      !sessionId
    ) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing fields' });
    }

    let caps;
    try {
      caps = await assertDocumentFileCapabilities(
        Number(projectId),
        filePath,
        email,
        'view',
        shareToken?.trim() || undefined,
      );
    } catch {
      return reply.code(403).send({ code: 403, data: null, message: 'Forbidden' });
    }

    const countsAsEditor = caps.countsAsEditor;

    let counts: { sessionCount: number; uniqueEditors: number };
    if (action === 'leave') {
      counts = releaseDocumentSession(Number(projectId), filePath, sessionId);
      releaseAllLeasesForSession(sessionId);
    } else {
      counts = touchDocumentSession(
        Number(projectId),
        filePath,
        sessionId,
        email,
        countsAsEditor,
      );
    }
    const state = counts.sessionCount > 0 ? 'ONLINE_EDITING' : 'IDLE';
    const editors = listDocumentEditors(Number(projectId), filePath);
    return {
      code: 0,
      data: {
        onlineCount: counts.uniqueEditors,
        sessionCount: counts.sessionCount,
        uniqueEditors: counts.uniqueEditors,
        state,
        editors,
      },
      message: 'ok',
    };
  });
}
