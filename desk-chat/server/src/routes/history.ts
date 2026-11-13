import { FastifyInstance } from 'fastify';
import { Op } from 'sequelize';
import Session from '../models/sessions';
import {
  saveSessionRecord,
  syncSessionRecord,
  upsertSessionMessages,
  deleteSessionMessage,
  upsertSessionMemory,
  saveSessionTree,
  PersistError,
} from '../services/history/persist';

/** Convert a PersistError into the route's {code,data,message} shape. */
const persistFailure = (err: unknown) => {
  if (err instanceof PersistError) {
    return { code: err.statusCode, data: null, message: err.message };
  }
  throw err;
};


export async function historyRoutes(fastify: FastifyInstance) {
  // POST /api/history/save_session — Create or update a session
  fastify.post('/save_session', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const sessionData = request.body as any;
    if (!sessionData.id) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing session id' });
    }

    try {
      return await saveSessionRecord(email, sessionData);
    } catch (err) {
      return persistFailure(err);
    }
  });

  // GET /api/history/get_session/:id
  fastify.get('/get_session/:id', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const { id } = request.params as any;
    const session = await Session.findOne({ where: { id, email } });
    if (!session) {
      return reply.code(404).send({ code: 404, data: null, message: 'Session not found' });
    }

    return { code: 0, data: session, message: '' };
  });

  // POST /api/history/get_sessions — Paginated session list
  fastify.post('/get_sessions', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const { offset = 0, limit = 20, projectId } = request.body as any;

    const whereClause: any = { email };
    if (projectId !== undefined && projectId !== null) {
      whereClause.projectId = projectId;
    }

    const sessions = await Session.findAll({
      where: whereClause,
      order: [
        ['pinned', 'DESC'],
        ['createdAt', 'DESC'],
      ],
      limit: Number(limit),
      offset: Number(offset),
    });

    return { code: 0, data: sessions, message: '' };
  });

  // GET /api/history/get_sessions — Also support GET
  fastify.get('/get_sessions', async (request, reply) => {
    const email = request.userEmail;
    console.log('=======================')
    console.log(email)
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const { offset = 0, limit = 20, projectId } = request.query as any;

    const whereClause: any = { email };
    if (projectId !== undefined && projectId !== null) {
      whereClause.projectId = Number(projectId);
    }

    const sessions = await Session.findAll({
      where: whereClause,
      order: [
        ['pinned', 'DESC'],
        ['createdAt', 'DESC'],
      ],
      limit: Number(limit),
      offset: Number(offset),
    });

    return { code: 0, data: sessions, message: '' };
  });

  // POST /api/history/search_sessions — Search sessions by keyword
  fastify.post('/search_sessions', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const { keyword = '', field = 'input', projectId } = request.body as any;

    const whereClause: any = { email };
    if (projectId !== undefined && projectId !== null) {
      whereClause.projectId = projectId;
    }

    // SQLite uses LIKE for case-insensitive search
    if (keyword.trim()) {
      whereClause[field] = { [Op.like]: `%${keyword}%` };
    }

    const sessions = await Session.findAll({
      where: whereClause,
      order: [['createdAt', 'DESC']],
    });

    return { code: 0, data: sessions, message: '' };
  });

  // POST /api/history/delete_session
  fastify.post('/delete_session', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const { id } = request.body as any;
    if (!id) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing session id' });
    }

    await Session.destroy({ where: { id, email } });
    return { code: 0, data: null, message: 'Session deleted' };
  });

  // POST /api/history/clear_sessions — Clear all sessions for the user
  fastify.post('/clear_sessions', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    await Session.destroy({ where: { email } });
    return { code: 0, data: null, message: 'All sessions cleared' };
  });

  // GET /api/history/get_all_sessions — Get all sessions (for internal use / sync)
  fastify.get('/get_all_sessions', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const sessions = await Session.findAll({
      where: { email },
      order: [['createdAt', 'DESC']],
    });

    return { code: 0, data: sessions, message: '' };
  });

  // ─────────────────────────────────────────────────────────────────────
  // Incremental sync endpoints (mirrors the enterprise split-table API).
  // The desk server keeps the single-table JSON blob schema; these routes
  // merge by message `_id` read-modify-write so the frontend can use the
  // SAME incremental protocol against both backends.
  // ─────────────────────────────────────────────────────────────────────

  // GET /api/history/capabilities — feature probe for the session service
  fastify.get('/capabilities', async (_request, _reply) => {
    return { code: 0, data: { incremental: true, syncSession: true }, message: '' };
  });

  // POST /api/history/sync_session — full split sync (same shape as save_session
  // with full messages/memory/tree; rebuilds the blob columns).
  fastify.post('/sync_session', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const sessionData = request.body as any;
    if (!sessionData.id) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing session id' });
    }

    return await syncSessionRecord(email, sessionData);
  });

  // POST /api/history/upsert_messages — append/upsert messages, merge by `_id`
  fastify.post('/upsert_messages', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    const { sessionId, messages: incoming } = request.body as any;
    if (!sessionId) return reply.code(400).send({ code: 400, data: null, message: 'Missing sessionId' });

    try {
      return await upsertSessionMessages(email, sessionId, incoming);
    } catch (err) {
      return persistFailure(err);
    }
  });

  // POST /api/history/delete_message — remove one message by its `_id`
  fastify.post('/delete_message', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    const { sessionId, id } = request.body as any;
    if (!sessionId || !id) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing sessionId or id' });
    }

    try {
      return await deleteSessionMessage(email, sessionId, id);
    } catch (err) {
      return persistFailure(err);
    }
  });

  // POST /api/history/upsert_memory — replace memory for a session
  fastify.post('/upsert_memory', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    const { sessionId, memory } = request.body as any;
    if (!sessionId) return reply.code(400).send({ code: 400, data: null, message: 'Missing sessionId' });

    try {
      return await upsertSessionMemory(email, sessionId, memory);
    } catch (err) {
      return persistFailure(err);
    }
  });

  // POST /api/history/save_tree — upsert the conversation tree
  fastify.post('/save_tree', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    const { sessionId, tree } = request.body as any;
    if (!sessionId) return reply.code(400).send({ code: 400, data: null, message: 'Missing sessionId' });

    try {
      return await saveSessionTree(email, sessionId, tree);
    } catch (err) {
      return persistFailure(err);
    }
  });
}