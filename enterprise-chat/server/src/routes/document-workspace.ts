import { FastifyInstance } from 'fastify';
import { documentDocType } from '../utils/onlyoffice-doc';
import { getOnlyOfficeConfig } from '../utils/onlyoffice-config';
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
import ProjectMember from '../models/project_members';
import DocumentShareGuest from '../models/document_share_guests';
import DocumentShareLink from '../models/document_share_links';
import User from '../models/users';

type RosterMember = {
  email: string;
  name: string | null;
  online: boolean;
  source: 'presence' | 'project_member' | 'share_guest';
};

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
    // 协作模式被后台关闭时拒绝协作在线状态上报（强约束，不只藏 UI）。
    const ooCfg = await getOnlyOfficeConfig();
    if (!ooCfg.collaboration) {
      return reply.code(403).send({ code: 403, data: null, message: 'Collaboration mode is disabled' });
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

  // GET /api/document/mention-roster?projectId=&filePath=&shareToken=
  // Mention candidates = online editors ∪ project members ∪ approved share guests.
  // `online` is best-effort (in-memory presence) and only affects UI grouping.
  fastify.get('/mention-roster', async (request, reply) => {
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
      await assertDocumentFileCapabilities(
        projectId,
        filePath,
        email,
        'chat',
        shareToken || undefined,
      );
    } catch (err: any) {
      const code = err?.statusCode === 403 ? 403 : 404;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Forbidden' });
    }

    // 协作模式被后台关闭时拒绝协作者名单查询（强约束，不只藏 UI）。
    const ooCfg = await getOnlyOfficeConfig();
    if (!ooCfg.collaboration) {
      return reply.code(403).send({ code: 403, data: null, message: 'Collaboration mode is disabled' });
    }

    const onlineEmails = listDocumentEditors(projectId, filePath).map((e) => e.email);
    const byEmail = new Map<string, RosterMember>();

    for (const em of onlineEmails) {
      byEmail.set(em, { email: em, name: null, online: true, source: 'presence' });
    }

    try {
      const members = (await ProjectMember.findAll({
        where: { projectId },
      })) as any[];
      for (const m of members) {
        const em = String(m.memberEmail || '').trim().toLowerCase();
        if (!em || byEmail.has(em)) continue;
        byEmail.set(em, {
          email: em,
          name: null,
          online: false,
          source: 'project_member',
        });
      }
    } catch {
      // project_members missing → ignore, guests/online still listed
    }

    try {
      const shares = (await DocumentShareLink.findAll({
        where: { projectId, filePath },
      })) as any[];
      const shareIds = shares.map((s) => Number(s.id));
      if (shareIds.length > 0) {
        const guests = (await DocumentShareGuest.findAll({
          where: { shareId: shareIds, status: 'approved' },
        })) as any[];
        for (const g of guests) {
          const em = String(g.guestEmail || '').trim().toLowerCase();
          if (!em || byEmail.has(em)) continue;
          byEmail.set(em, {
            email: em,
            name: null,
            online: false,
            source: 'share_guest',
          });
        }
      }
    } catch {
      // share tables missing → ignore
    }

    // Best-effort display names.
    const emails = [...byEmail.keys()];
    if (emails.length > 0) {
      try {
        const users = (await User.findAll({
          where: { email: emails } as any,
        })) as any[];
        const nameByEmail = new Map<string, string>();
        for (const u of users) {
          const em = String(u.email || '').trim().toLowerCase();
          const nm = String(u.name || '').trim();
          if (em && nm) nameByEmail.set(em, nm);
        }
        for (const [em, member] of byEmail) {
          member.name = nameByEmail.get(em) || null;
        }
      } catch {
        // names optional
      }
    }

    const members = [...byEmail.values()].sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      return a.email.localeCompare(b.email);
    });

    return { code: 0, data: { members }, message: 'ok' };
  });
}
