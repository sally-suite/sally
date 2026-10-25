import { FastifyInstance } from 'fastify';
import {
  getNotificationActionableCount,
  listNotificationInbox,
  markAllNotificationsRead,
  markNotificationRead,
} from '../service/notification-center';
import type { UserNotificationType } from '../models/user_notifications';

export async function notificationRoutes(fastify: FastifyInstance) {
  // GET /api/notifications/inbox?filter=pending|all&limit=&offset=&projectId=&type=
  fastify.get('/inbox', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const q = request.query as {
      filter?: string;
      limit?: string;
      offset?: string;
      projectId?: string;
      type?: string;
    };
    const filter = q.filter === 'pending' ? 'pending' : 'all';
    const limit = q.limit ? Number(q.limit) : undefined;
    const offset = q.offset ? Number(q.offset) : undefined;
    const projectId = q.projectId ? Number(q.projectId) : undefined;
    const type = q.type as UserNotificationType | undefined;
    try {
      const data = await listNotificationInbox(email, {
        filter,
        limit,
        offset,
        projectId: Number.isFinite(projectId) ? projectId : undefined,
        type,
      });
      return { code: 0, data, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // GET /api/notifications/pending-count?projectId=&type=
  fastify.get('/pending-count', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const q = request.query as { projectId?: string; type?: string };
    const projectId = q.projectId ? Number(q.projectId) : undefined;
    const type = q.type as UserNotificationType | undefined;
    try {
      const count = await getNotificationActionableCount(email, {
        projectId: Number.isFinite(projectId) ? projectId : undefined,
        type,
      });
      return { code: 0, data: { count }, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // POST /api/notifications/mark-read
  fastify.post('/mark-read', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { id } = request.body as { id?: number };
    if (!id) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing id' });
    }
    try {
      await markNotificationRead(email, Number(id));
      return { code: 0, data: { ok: true }, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });

  // POST /api/notifications/mark-all-read
  fastify.post('/mark-all-read', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    try {
      await markAllNotificationsRead(email);
      return { code: 0, data: { ok: true }, message: 'ok' };
    } catch (err: any) {
      const code = err?.statusCode || 500;
      return reply.code(code).send({ code, data: null, message: err?.message || 'Failed' });
    }
  });
}
