import { FastifyInstance } from 'fastify';
import { Op } from 'sequelize';
import sequelize from '../models/db';
import Session from '../models/sessions';
import SessionMessage from '../models/session_messages';
import SessionMemory from '../models/session_memory';
import SessionTree from '../models/session_trees';

const safeJson = (v: any): any => {
  if (!v) return v;
  try {
    return typeof v === 'string' ? JSON.parse(v) : v;
  } catch {
    return v;
  }
};

/** Normalize a client message into a session_messages row shape. */
const toMessageRow = (sessionId: string, m: any, seq: number) => ({
  sessionId,
  // Client-side `_id` — powers the (session_id, msg_id) unique index so repeated
  // upserts of the same message are idempotent.
  msgId: m._id != null ? String(m._id) : null,
  seq,
  role: m.role || null,
  type: m.type || null,
  content: m,
  sender: m.from ?? null,
  mentions: m.mentions ?? null,
  context: typeof m.context === 'string' ? m.context : null,
  contextItems: m.contextItems ?? null,
  tool: m.tool ?? null,
  position: m.position ?? null,
  isDeleted: false,
});

/** Bulk-create messages; on unique (session_id, msg_id) conflict, refresh the row. */
const upsertMessageRows = (sessionId: string, rows: any[], transaction?: any) =>
  SessionMessage.bulkCreate(rows, {
    transaction,
    updateOnDuplicate: ['msgId', 'seq', 'role', 'type', 'content', 'sender', 'mentions', 'context', 'contextItems', 'tool', 'position', 'isDeleted', 'updatedAt'],
  });

/** Convert a Session instance into a lightweight list item (no messages/memory/images/tree). */
const toLightweight = (session: any) => {
  const data = session.toJSON ? session.toJSON() : session;
  const input = data.input || '';
  return {
    id: data.id,
    agent: data.agent,
    model: data.model,
    input,
    // Include a minimal preview so list UIs that read `messages[0].content`
    // (session-list / nav-left) keep working without the full message payload.
    messages: input ? [{ content: input }] : [],
    tasks: safeJson(data.tasks),
    projectId: data.projectId,
    docType: data.docType,
    docId: data.docId,
    docName: data.docName,
    pinned: data.pinned,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
};

/**
 * Build a full Session detail from the split tables, falling back to the legacy
 * JSON columns. Images are intentionally NOT stored/restored in the enterprise
 * edition — they follow the desk flow and live in the project folder, so we
 * return `images: undefined` and the frontend loads an empty image cache.
 */
async function buildSessionDetail(session: any): Promise<any> {
  const data = session.toJSON ? session.toJSON() : session;
  const id = data.id;

  // 三个查询相互独立，并行执行以降低会话详情接口延迟
  const [msgRows, memRows, treeRow] = await Promise.all([
    SessionMessage.findAll({
      where: { sessionId: id, isDeleted: false },
      order: [['seq', 'ASC'], ['id', 'ASC']],
    }),
    SessionMemory.findAll({
      where: { sessionId: id },
      order: [['seq', 'ASC']],
    }),
    SessionTree.findByPk(id),
  ]);

  let messages = msgRows.map((r) => r.getDataValue('content')).filter(Boolean);
  if (!messages.length && data.messages) messages = safeJson(data.messages);

  let memory = memRows.map((r) => r.getDataValue('value')).filter(Boolean);
  if (!memory.length && data.memory) memory = safeJson(data.memory);

  let tree = treeRow?.getDataValue('tree') ?? null;
  if (!tree && data.tree) tree = safeJson(data.tree);

  return {
    id,
    agent: data.agent,
    model: data.model,
    input: data.input,
    messages,
    memory,
    images: undefined,
    tasks: safeJson(data.tasks),
    projectId: data.projectId,
    docType: data.docType,
    docId: data.docId,
    docName: data.docName,
    pinned: data.pinned,
    tree,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export async function historyRoutes(fastify: FastifyInstance) {
  // GET /api/history/capabilities — feature probe for the session service
  fastify.get('/capabilities', async (_request, _reply) => {
    return { code: 0, data: { incremental: true, syncSession: true }, message: '' };
  });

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

    const record: any = {
      id: sessionData.id,
      email,
      agent: sessionData.agent || '',
      model: sessionData.model || '',
      input: sessionData.input || '',
      messages: sessionData.messages || [],
      memory: sessionData.memory || [],
      images: sessionData.images || null,
      tasks: sessionData.tasks || [],
      projectId: sessionData.projectId !== undefined && sessionData.projectId !== null ? sessionData.projectId : null,
      docType: sessionData.docType !== undefined ? sessionData.docType : (existing?.getDataValue('docType') ?? null),
      docId: sessionData.docId !== undefined ? sessionData.docId : (existing?.getDataValue('docId') ?? null),
      docName: sessionData.docName !== undefined ? sessionData.docName : (existing?.getDataValue('docName') ?? null),
      pinned: sessionData.pinned !== undefined ? sessionData.pinned : (existing?.getDataValue('pinned') || false),
      tree: sessionData.tree || null,
      source: sessionData.source || existing?.getDataValue('source') || 'chat',
    };

    // Preserve original createdAt if session already exists
    if (existing) {
      record.createdAt = existing.getDataValue('createdAt');
    }

    // Split-table write: full-blob clients (legacy desk / old builds) save the
    // whole session here. Write the heavy fields into the dedicated tables in
    // ONE transaction so the read path (`buildSessionDetail`) sees consistent
    // data and legacy JSON columns stop drifting from the split tables.
    const incomingMessages = (sessionData.messages || []).filter((m: any) => m && m.type !== 'card');
    const incomingMemory = sessionData.memory || [];
    const hasHeavyPayload = incomingMessages.length > 0 || incomingMemory.length > 0 || sessionData.tree;

    await sequelize.transaction(async (t) => {
      await Session.upsert(record, { transaction: t });

      if (hasHeavyPayload) {
        await SessionMessage.destroy({ where: { sessionId: sessionData.id }, transaction: t });
        if (incomingMessages.length) {
          await upsertMessageRows(
            sessionData.id,
            incomingMessages.map((m: any, idx: number) => toMessageRow(sessionData.id, m, idx)),
            t
          );
        }
        await SessionMemory.destroy({ where: { sessionId: sessionData.id }, transaction: t });
        if (incomingMemory.length) {
          await SessionMemory.bulkCreate(
            incomingMemory.map((m: any, idx: number) => ({
              sessionId: sessionData.id,
              memoryKey: m.key != null ? String(m.key) : `idx_${idx}`,
              value: m,
              seq: idx,
            })),
            { transaction: t }
          );
        }
        if (sessionData.tree) {
          await SessionTree.upsert({ sessionId: sessionData.id, tree: sessionData.tree }, { transaction: t });
        }
      }
    });

    return { code: 0, data: record, message: existing ? 'Session updated' : 'Session created' };
  });

  // GET /api/history/get_session/:id
  // Note: the shared `gen` client sends GET params as a query string (it does
  // NOT substitute `:id`), so requests arrive as `/get_session/:id?id=<real>`.
  // Accept the id from the query as well as the path param.
  fastify.get('/get_session/:id', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const { id: paramId } = request.params as any;
    const queryId = (request.query as any)?.id;
    const id = (paramId && paramId !== ':id') ? paramId : queryId;
    if (!id) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing session id' });
    }

    const session = await Session.findOne({ where: { id, email } });
    if (!session) {
      return reply.code(404).send({ code: 404, data: null, message: 'Session not found' });
    }

    const detail = await buildSessionDetail(session);

    return { code: 0, data: detail, message: '' };
  });

  // POST /api/history/get_sessions — Paginated session list
  fastify.post('/get_sessions', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const { offset = 0, limit = 20, projectId, docType } = request.body as any;

    const whereClause: any = { email };
    if (projectId !== undefined && projectId !== null) {
      whereClause.projectId = projectId;
    }
    if (docType) {
      // Include legacy rows (docType = NULL) so sessions created before the
      // docType column still show up.
      whereClause.docType = { [Op.or]: [docType, null] };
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

    return { code: 0, data: sessions.map(toLightweight), message: '' };
  });

  // GET /api/history/get_sessions — Also support GET
  fastify.get('/get_sessions', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const { offset = 0, limit = 20, projectId, docType } = request.query as any;

    const whereClause: any = { email };
    if (projectId !== undefined && projectId !== null) {
      whereClause.projectId = Number(projectId);
    }
    if (docType) {
      whereClause.docType = { [Op.or]: [docType, null] };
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

    return { code: 0, data: sessions.map(toLightweight), message: '' };
  });

  // POST /api/history/search_sessions — Search sessions by keyword
  fastify.post('/search_sessions', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const body = request.body as any;
    const { keyword = '', projectId, docType } = body;
    const field = ['input', 'docName'].includes(body?.field)
      ? body.field
      : 'input';

    const whereClause: any = { email };
    if (projectId !== undefined && projectId !== null) {
      whereClause.projectId = projectId;
    }
    if (docType) {
      whereClause.docType = { [Op.or]: [docType, null] };
    }

    // SQLite uses LIKE for case-insensitive search
    if (keyword.trim()) {
      whereClause[field] = { [Op.like]: `%${keyword}%` };
    }

    const sessions = await Session.findAll({
      where: whereClause,
      order: [['createdAt', 'DESC']],
    });

    return { code: 0, data: sessions.map(toLightweight), message: '' };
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

    await sequelize.transaction(async (t) => {
      await Session.destroy({ where: { id, email }, transaction: t });
      await SessionMessage.destroy({ where: { sessionId: id }, transaction: t });
      await SessionMemory.destroy({ where: { sessionId: id }, transaction: t });
      await SessionTree.destroy({ where: { sessionId: id }, transaction: t });
    });
    return { code: 0, data: null, message: 'Session deleted' };
  });

  // POST /api/history/clear_sessions — Clear all sessions for the user
  fastify.post('/clear_sessions', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const rows = await Session.findAll({ where: { email }, attributes: ['id'] });
    const ids = rows.map((r) => String(r.getDataValue('id')));
    if (ids.length === 0) {
      return { code: 0, data: null, message: 'All sessions cleared' };
    }
    // One batched transactional delete instead of N × 3 sequential destroys.
    await sequelize.transaction(async (t) => {
      await Session.destroy({ where: { email }, transaction: t });
      await SessionMessage.destroy({ where: { sessionId: { [Op.in]: ids } }, transaction: t });
      await SessionMemory.destroy({ where: { sessionId: { [Op.in]: ids } }, transaction: t });
      await SessionTree.destroy({ where: { sessionId: { [Op.in]: ids } }, transaction: t });
    });
    return { code: 0, data: null, message: 'All sessions cleared' };
  });

  // GET /api/history/get_all_sessions — Get all sessions (for internal use / sync)
  fastify.get('/get_all_sessions', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const { docType } = request.query as any;

    const whereClause: any = { email };
    if (docType) {
      whereClause.docType = { [Op.or]: [docType, null] };
    }

    const sessions = await Session.findAll({
      where: whereClause,
      order: [['createdAt', 'DESC']],
    });

    return { code: 0, data: sessions.map(toLightweight), message: '' };
  });

  // ─────────────────────────────────────────────────────────────────────
  // Enterprise-only split-table endpoints. The frontend `session.enter.ts`
  // (only the enterprise build) talks to these. Online / desktop builds
  // keep using the legacy endpoints above, so this is backward compatible.
  // ─────────────────────────────────────────────────────────────────────

  // POST /api/history/sync_session — Full split sync (metadata + messages +
  // memory + tree + attachments). Accepts the same shape as `/save_session`.
  fastify.post('/sync_session', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const sessionData = request.body as any;
    if (!sessionData.id) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing session id' });
    }
    const id = sessionData.id;

    const existing = await Session.findByPk(id);
    const record: any = {
      id,
      email,
      agent: sessionData.agent || '',
      model: sessionData.model || '',
      input: sessionData.input || '',
      messages: [],
      memory: [],
      images: null,
      tasks: sessionData.tasks || [],
      projectId: sessionData.projectId !== undefined && sessionData.projectId !== null ? sessionData.projectId : null,
      docType: sessionData.docType !== undefined ? sessionData.docType : (existing?.getDataValue('docType') ?? null),
      docId: sessionData.docId !== undefined ? sessionData.docId : (existing?.getDataValue('docId') ?? null),
      docName: sessionData.docName !== undefined ? sessionData.docName : (existing?.getDataValue('docName') ?? null),
      pinned: sessionData.pinned !== undefined ? sessionData.pinned : (existing?.getDataValue('pinned') || false),
      tree: null,
      source: sessionData.source || existing?.getDataValue('source') || 'chat',
    };
    if (existing) {
      record.createdAt = existing.getDataValue('createdAt');
    }

    const messages = (sessionData.messages || []).filter((m: any) => m && m.type !== 'card');
    const memory = sessionData.memory || [];

    // All split-table writes run in ONE transaction so a failure leaves the
    // previous consistent state intact (no half-deleted messages).
    await sequelize.transaction(async (t) => {
      await Session.upsert(record, { transaction: t });

      // messages → session_messages
      await SessionMessage.destroy({ where: { sessionId: id }, transaction: t });
      if (messages.length) {
        await upsertMessageRows(
          id,
          messages.map((m: any, idx: number) => toMessageRow(id, m, idx)),
          t
        );
      }

      // memory → session_memory
      await SessionMemory.destroy({ where: { sessionId: id }, transaction: t });
      if (memory.length) {
        await SessionMemory.bulkCreate(
          memory.map((m: any, idx: number) => ({
            sessionId: id,
            memoryKey: m.key != null ? String(m.key) : `idx_${idx}`,
            value: m,
            seq: idx,
          })),
          { transaction: t }
        );
      }

      // tree → session_trees
      await SessionTree.destroy({ where: { sessionId: id }, transaction: t });
      if (sessionData.tree) {
        await SessionTree.create({ sessionId: id, tree: sessionData.tree }, { transaction: t });
      }
    });

    return { code: 0, data: { id }, message: existing ? 'Session updated' : 'Session created' };
  });

  // POST /api/history/upsert_messages — Append/upsert messages for a session
  fastify.post('/upsert_messages', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    const { sessionId, messages: incoming } = request.body as any;
    if (!sessionId) return reply.code(400).send({ code: 400, data: null, message: 'Missing sessionId' });

    // 事务 + 会话行锁：并发写同一会话（多设备/重试）时串行化 MAX(seq) 分配，
    // 避免 seq 撞号导致消息乱序。
    const list = (incoming || []).filter((m: any) => m && m.type !== 'card');
    if (!list.length) {
      return { code: 0, data: { sessionId }, message: 'Messages upserted' };
    }

    await sequelize.transaction(async (t) => {
      const exists = await Session.findOne({
        where: { id: sessionId, email },
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (!exists) {
        throw Object.assign(new Error('Session not found'), { statusCode: 404 });
      }

      const last = await SessionMessage.findOne({
        where: { sessionId },
        order: [['seq', 'DESC']],
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      let base = last ? Number(last.getDataValue('seq')) + 1 : 0;
      await upsertMessageRows(
        sessionId,
        list.map((m: any) => toMessageRow(sessionId, m, base++)),
        t
      );
    });

    return { code: 0, data: { sessionId }, message: 'Messages upserted' };
  });

  // POST /api/history/delete_message — Hard-delete a single message by its _id
  fastify.post('/delete_message', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    const { sessionId, id } = request.body as any;
    if (!sessionId || !id) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing sessionId or id' });
    }

    const exists = await Session.findOne({ where: { id: sessionId, email } });
    if (!exists) return reply.code(404).send({ code: 404, data: null, message: 'Session not found' });

    // Primary: dedicated msgId column (reliable). Fallback: JSONB containment
    // for rows written before the msgId column existed.
    await SessionMessage.destroy({
      where: {
        sessionId,
        [Op.or]: [
          { msgId: String(id) },
          { msgId: null, content: { _id: id } },
        ],
      } as any,
    });
    return { code: 0, data: null, message: 'Message deleted' };
  });

  // POST /api/history/upsert_memory — Replace memory for a session
  fastify.post('/upsert_memory', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    const { sessionId, memory } = request.body as any;
    if (!sessionId) return reply.code(400).send({ code: 400, data: null, message: 'Missing sessionId' });

    const exists = await Session.findOne({ where: { id: sessionId, email } });
    if (!exists) return reply.code(404).send({ code: 404, data: null, message: 'Session not found' });

    await SessionMemory.destroy({ where: { sessionId } });
    const list = memory || [];
    if (list.length) {
      await SessionMemory.bulkCreate(
        list.map((m: any, idx: number) => ({
          sessionId,
          memoryKey: m.key != null ? String(m.key) : `idx_${idx}`,
          value: m,
          seq: idx,
        }))
      );
    }
    return { code: 0, data: null, message: 'Memory upserted' };
  });

  // POST /api/history/save_tree — Upsert the conversation tree
  fastify.post('/save_tree', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    const { sessionId, tree } = request.body as any;
    if (!sessionId) return reply.code(400).send({ code: 400, data: null, message: 'Missing sessionId' });

    const exists = await Session.findOne({ where: { id: sessionId, email } });
    if (!exists) return reply.code(404).send({ code: 404, data: null, message: 'Session not found' });

    await SessionTree.upsert({ sessionId, tree: tree || null });
    return { code: 0, data: null, message: 'Tree saved' };
  });
}