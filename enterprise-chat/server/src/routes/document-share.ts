import { FastifyInstance } from 'fastify';
import {
  approveDocumentShareGuest,
  createDocumentShareLink,
  disableDocumentShareLink,
  getDocumentSharePreview,
  getDocumentShareResolve,
  countPendingDocumentShareRequestsForProject,
  inviteDocumentShareGuest,
  listApprovedDocumentShareGuests,
  listDocumentShareLinks,
  listDocumentShareRequests,
  rejectDocumentShareGuest,
  requestDocumentShareEdit,
  revokeDocumentShareGuest,
} from '../service/document-share';
import { assertShareRequestRateLimit } from '../service/document-share-rate';
import { recordAudit } from '../service/audit-log';
import type { DocumentShareLinkMode } from '../models/document_share_links';

/** Default project uses id 0 — must not treat 0 as missing. */
function parseShareProjectIdQuery(raw: string | number | undefined): number {
  if (raw === undefined || raw === '') return NaN;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

function parseShareProjectIdBody(raw: unknown): number {
  if (raw === undefined || raw === null) return NaN;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

function auditShare(
  request: { userEmail?: string; ip?: string; headers?: Record<string, unknown> },
  suffix: string,
  body: Record<string, unknown>,
): void {
  const email = request.userEmail || '';
  void recordAudit({
    email,
    path: `/api/document/share/${suffix}`,
    method: 'POST',
    body,
    ip: request.ip,
    userAgent: String(request.headers?.['user-agent'] || ''),
    success: true,
  });
}

export async function documentShareRoutes(fastify: FastifyInstance) {
  // GET /api/document/share/resolve?token= — token-first capabilities
  fastify.get('/share/resolve', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { token } = request.query as { token?: string };
    if (!token?.trim()) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing token' });
    }
    try {
      const data = await getDocumentShareResolve(token.trim(), email);
      return { code: 0, data, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // GET /api/document/share/pending-count?projectId=
  fastify.get('/share/pending-count', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId: raw } = request.query as { projectId?: string | number };
    const projectId = parseShareProjectIdQuery(raw);
    if (!Number.isFinite(projectId)) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId' });
    }
    try {
      const count = await countPendingDocumentShareRequestsForProject(email, projectId);
      return { code: 0, data: { count }, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // GET /api/document/share/preview?token=
  fastify.get('/share/preview', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { token } = request.query as { token?: string };
    if (!token?.trim()) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing token' });
    }
    try {
      const data = await getDocumentSharePreview(token.trim(), email);
      return { code: 0, data, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // POST /api/document/share/create
  fastify.post('/share/create', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId, filePath, linkMode } = request.body as {
      projectId?: number;
      filePath?: string;
      linkMode?: DocumentShareLinkMode;
    };
    const pid = parseShareProjectIdBody(projectId);
    if (!Number.isFinite(pid) || !filePath?.trim()) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    }
    try {
      const row = await createDocumentShareLink(
        email,
        pid,
        filePath.trim(),
        linkMode === 'view_only' ? 'view_only' : 'request_edit',
      );
      auditShare(request, 'create', {
        projectId: pid,
        filePath: filePath.trim(),
        linkMode: row.linkMode,
        token: row.token,
      });
      return {
        code: 0,
        data: {
          token: row.token,
          linkMode: row.linkMode,
          enabled: row.enabled,
        },
        message: 'ok',
      };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // GET /api/document/share/list?projectId=&filePath=
  fastify.get('/share/list', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId: raw, filePath } = request.query as {
      projectId?: string | number;
      filePath?: string;
    };
    const projectId = parseShareProjectIdQuery(raw);
    if (!Number.isFinite(projectId) || !filePath?.trim()) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    }
    try {
      const rows = await listDocumentShareLinks(email, projectId, filePath.trim());
      return {
        code: 0,
        data: rows.map((r) => ({
          token: r.token,
          linkMode: r.linkMode,
          enabled: r.enabled,
          createdAt: r.createdAt,
        })),
        message: 'ok',
      };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // POST /api/document/share/disable
  fastify.post('/share/disable', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { token } = request.body as { token?: string };
    if (!token?.trim()) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing token' });
    }
    try {
      const ok = await disableDocumentShareLink(email, token.trim());
      if (!ok) {
        return reply.code(404).send({ code: 404, data: null, message: 'Link not found' });
      }
      auditShare(request, 'disable', { token: token.trim() });
      return { code: 0, data: { ok: true }, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // POST /api/document/share/request
  fastify.post('/share/request', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { token, message } = request.body as { token?: string; message?: string };
    if (!token?.trim()) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing token' });
    }
    try {
      const trimmed = token.trim();
      assertShareRequestRateLimit(`${email}:${trimmed}`);
      const clientIp = request.ip || 'unknown';
      assertShareRequestRateLimit(`ip:${clientIp}:${trimmed}`, 10, 60 * 60 * 1000);
      const row = await requestDocumentShareEdit(email, trimmed, message);
      auditShare(request, 'request', { token: trimmed });
      return {
        code: 0,
        data: { status: row.status, message: row.message },
        message: 'ok',
      };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // GET /api/document/share/requests?projectId=&filePath=
  fastify.get('/share/requests', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId: raw, filePath } = request.query as {
      projectId?: string | number;
      filePath?: string;
    };
    const projectId = parseShareProjectIdQuery(raw);
    if (!Number.isFinite(projectId) || !filePath?.trim()) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    }
    try {
      const list = await listDocumentShareRequests(email, projectId, filePath.trim());
      return { code: 0, data: list, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // GET /api/document/share/guests?projectId=&filePath=
  fastify.get('/share/guests', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId: raw, filePath } = request.query as {
      projectId?: string | number;
      filePath?: string;
    };
    const projectId = parseShareProjectIdQuery(raw);
    if (!Number.isFinite(projectId) || !filePath?.trim()) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing projectId or filePath' });
    }
    try {
      const list = await listApprovedDocumentShareGuests(email, projectId, filePath.trim());
      return { code: 0, data: list, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // POST /api/document/share/approve
  fastify.post('/share/approve', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId, filePath, requesterEmail } = request.body as {
      projectId?: number;
      filePath?: string;
      requesterEmail?: string;
    };
    const pid = parseShareProjectIdBody(projectId);
    if (!Number.isFinite(pid) || !filePath?.trim() || !requesterEmail?.trim()) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing fields' });
    }
    try {
      await approveDocumentShareGuest(email, pid, filePath.trim(), requesterEmail.trim());
      auditShare(request, 'approve', {
        projectId: pid,
        filePath: filePath.trim(),
        requesterEmail: requesterEmail.trim(),
      });
      return { code: 0, data: { ok: true }, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // POST /api/document/share/reject
  fastify.post('/share/reject', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId, filePath, requesterEmail } = request.body as {
      projectId?: number;
      filePath?: string;
      requesterEmail?: string;
    };
    const pid = parseShareProjectIdBody(projectId);
    if (!Number.isFinite(pid) || !filePath?.trim() || !requesterEmail?.trim()) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing fields' });
    }
    try {
      await rejectDocumentShareGuest(email, pid, filePath.trim(), requesterEmail.trim());
      auditShare(request, 'reject', {
        projectId: pid,
        filePath: filePath.trim(),
        requesterEmail: requesterEmail.trim(),
      });
      return { code: 0, data: { ok: true }, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // POST /api/document/share/revoke
  fastify.post('/share/revoke', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId, filePath, guestEmail } = request.body as {
      projectId?: number;
      filePath?: string;
      guestEmail?: string;
    };
    const pid = parseShareProjectIdBody(projectId);
    if (!Number.isFinite(pid) || !filePath?.trim() || !guestEmail?.trim()) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing fields' });
    }
    try {
      await revokeDocumentShareGuest(email, pid, filePath.trim(), guestEmail.trim());
      auditShare(request, 'revoke', {
        projectId: pid,
        filePath: filePath.trim(),
        guestEmail: guestEmail.trim(),
      });
      return { code: 0, data: { ok: true }, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // POST /api/document/share/invite
  fastify.post('/share/invite', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { projectId, filePath, guestEmail } = request.body as {
      projectId?: number;
      filePath?: string;
      guestEmail?: string;
    };
    const pid = parseShareProjectIdBody(projectId);
    if (!Number.isFinite(pid) || !filePath?.trim() || !guestEmail?.trim()) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing fields' });
    }
    try {
      const data = await inviteDocumentShareGuest(
        email,
        pid,
        filePath.trim(),
        guestEmail.trim(),
      );
      auditShare(request, 'invite', {
        projectId: pid,
        filePath: filePath.trim(),
        guestEmail: guestEmail.trim(),
        alreadyApproved: data.alreadyApproved,
      });
      return { code: 0, data, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });
}
