import { FastifyInstance } from 'fastify';
import { Op } from 'sequelize';
import Session from '../models/sessions';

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

    // Get existing session to preserve pinned if present
    const existing = await Session.findByPk(sessionData.id);

    // Preserve existing heavy fields when the client sends a metadata-only
    // update (incremental sync sends messages: [] / memory: [] / tree: null).
    // Without this the blob columns would be wiped on every metadata save.
    const metadataOnly =
      (!sessionData.messages || sessionData.messages.length === 0) &&
      (!sessionData.memory || sessionData.memory.length === 0) &&
      !sessionData.tree;

    const existingData: any = existing ? (existing.toJSON ? existing.toJSON() : existing) : null;

    const record: any = {
      id: sessionData.id,
      email,
      agent: sessionData.agent || '',
      model: sessionData.model || '',
      input: sessionData.input || '',
      messages: metadataOnly && existingData
        ? existingData.messages
        : (sessionData.messages || []),
      memory: metadataOnly && existingData
        ? existingData.memory
        : (sessionData.memory || []),
      images: sessionData.images || null,
      tasks: sessionData.tasks || [],
      projectId: sessionData.projectId !== undefined && sessionData.projectId !== null ? sessionData.projectId : null,
      pinned: sessionData.pinned !== undefined ? sessionData.pinned : (existing?.getDataValue('pinned') || false),
      tree: metadataOnly && existingData ? existingData.tree : (sessionData.tree || null),
    };

    // Preserve original createdAt if session already exists
    if (existing) {
      record.createdAt = existing.getDataValue('createdAt');
    }

    await Session.upsert(record);

    return { code: 0, data: record, message: existing ? 'Session updated' : 'Session created' };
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

  /** Parse the raw JSON blob columns of a session row. */
  const parseBlob = (raw: unknown): any => {
    if (!raw) return null;
    if (typeof raw !== 'string') return raw;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };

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

    const existing = await Session.findByPk(sessionData.id);
    const record: any = {
      id: sessionData.id,
      email,
      agent: sessionData.agent || '',
      model: sessionData.model || '',
      input: sessionData.input || '',
      messages: (sessionData.messages || []).filter((m: any) => m && m.type !== 'card'),
      memory: sessionData.memory || [],
      images: null,
      tasks: sessionData.tasks || [],
      projectId: sessionData.projectId !== undefined && sessionData.projectId !== null ? sessionData.projectId : null,
      pinned: sessionData.pinned !== undefined ? sessionData.pinned : (existing?.getDataValue('pinned') || false),
      tree: sessionData.tree || null,
    };
    if (existing) {
      record.createdAt = existing.getDataValue('createdAt');
    }
    await Session.upsert(record);
    return { code: 0, data: { id: sessionData.id }, message: existing ? 'Session updated' : 'Session created' };
  });

  // POST /api/history/upsert_messages — append/upsert messages, merge by `_id`
  fastify.post('/upsert_messages', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    const { sessionId, messages: incoming } = request.body as any;
    if (!sessionId) return reply.code(400).send({ code: 400, data: null, message: 'Missing sessionId' });

    const list = (incoming || []).filter((m: any) => m && m.type !== 'card');
    if (!list.length) {
      return { code: 0, data: { sessionId }, message: 'Messages upserted' };
    }

    const session = await Session.findOne({ where: { id: sessionId, email } });
    if (!session) return reply.code(404).send({ code: 404, data: null, message: 'Session not found' });

    const current: any[] = parseBlob(session.getDataValue('messages')) || [];
    const byId = new Map<string, any>();
    for (const m of current) {
      if (m && m._id != null) byId.set(String(m._id), m);
    }
    for (const m of list) {
      // Upsert semantics: existing _id refreshes content, new _id appends.
      if (m._id != null && byId.has(String(m._id))) {
        byId.set(String(m._id), { ...byId.get(String(m._id)), ...m });
      } else {
        current.push(m);
        if (m._id != null) byId.set(String(m._id), m);
      }
    }
    await session.update({ messages: current });
    return { code: 0, data: { sessionId }, message: 'Messages upserted' };
  });

  // POST /api/history/delete_message — remove one message by its `_id`
  fastify.post('/delete_message', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    const { sessionId, id } = request.body as any;
    if (!sessionId || !id) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing sessionId or id' });
    }

    const session = await Session.findOne({ where: { id: sessionId, email } });
    if (!session) return reply.code(404).send({ code: 404, data: null, message: 'Session not found' });

    const current: any[] = parseBlob(session.getDataValue('messages')) || [];
    const next = current.filter((m) => !(m && String(m._id) === String(id)));
    if (next.length !== current.length) {
      await session.update({ messages: next });
    }
    return { code: 0, data: null, message: 'Message deleted' };
  });

  // POST /api/history/upsert_memory — replace memory for a session
  fastify.post('/upsert_memory', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    const { sessionId, memory } = request.body as any;
    if (!sessionId) return reply.code(400).send({ code: 400, data: null, message: 'Missing sessionId' });

    const session = await Session.findOne({ where: { id: sessionId, email } });
    if (!session) return reply.code(404).send({ code: 404, data: null, message: 'Session not found' });

    await session.update({ memory: memory || [] });
    return { code: 0, data: null, message: 'Memory upserted' };
  });

  // POST /api/history/save_tree — upsert the conversation tree
  fastify.post('/save_tree', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    const { sessionId, tree } = request.body as any;
    if (!sessionId) return reply.code(400).send({ code: 400, data: null, message: 'Missing sessionId' });

    const session = await Session.findOne({ where: { id: sessionId, email } });
    if (!session) return reply.code(404).send({ code: 404, data: null, message: 'Session not found' });

    await session.update({ tree: tree || null });
    return { code: 0, data: null, message: 'Tree saved' };
  });
}