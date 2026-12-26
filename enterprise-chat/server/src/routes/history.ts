import { FastifyInstance } from 'fastify';
import { Op } from 'sequelize';
import sequelize from '../models/db';
import Session from '../models/sessions';
import SessionMessage from '../models/session_messages';
import SessionMemory from '../models/session_memory';
import SessionTree from '../models/session_trees';
import AgentSubRun from '../models/agent_sub_runs';
import { listSubRuns } from '../services/agent-loop/sub-runs';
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

const safeJson = (v: any): any => {
  if (!v) return v;
  try {
    return typeof v === 'string' ? JSON.parse(v) : v;
  } catch {
    return v;
  }
};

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
    // Sub-agent delegation: child sessions carry their parent (null = top-level).
    parentSessionId: data.parentSessionId ?? null,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
};

/**
 * Sub-agent delegation (design §6.6): attach each top-level session's child-session
 * count so the tree UI knows which rows are expandable without N sub_runs
 * probes. One grouped query per list call.
 */
async function attachSubCounts(email: string, sessions: any[]): Promise<any[]> {
  const ids = sessions.map((s) => (s.toJSON ? s.toJSON() : s).id);
  if (!ids.length) return sessions.map(toLightweight);
  const groups: any[] = await Session.findAll({
    where: { email, parentSessionId: { [Op.in]: ids } },
    attributes: ['parentSessionId', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
    group: ['parentSessionId'],
    raw: true,
  });
  const counts = new Map(groups.map((g) => [String(g.parentSessionId), Number(g.count)]));
  return sessions.map((s) => ({
    ...toLightweight(s),
    subCount: counts.get(String((s.toJSON ? s.toJSON() : s).id)) ?? 0,
  }));
}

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
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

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

    const { offset = 0, limit = 20, projectId, docType, parentSessionId } = request.body as any;

    const whereClause: any = { email };
    if (projectId !== undefined && projectId !== null) {
      whereClause.projectId = projectId;
    }
    if (docType) {
      // Include legacy rows (docType = NULL) so sessions created before the
      // docType column still show up.
      whereClause.docType = { [Op.or]: [docType, null] };
    }
    // Sub-agent delegation (design §6.6): top-level list hides child sessions — they
    // surface under their parent via ?parentSessionId= (conversation tree).
    if (parentSessionId) {
      whereClause.parentSessionId = parentSessionId;
    } else {
      whereClause.parentSessionId = { [Op.is]: null };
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

    return { code: 0, data: await attachSubCounts(email, sessions), message: '' };
  });

  // GET /api/history/get_sessions — Also support GET
  fastify.get('/get_sessions', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }

    const { offset = 0, limit = 20, projectId, docType, parentSessionId } = request.query as any;

    const whereClause: any = { email };
    if (projectId !== undefined && projectId !== null) {
      whereClause.projectId = Number(projectId);
    }
    if (docType) {
      whereClause.docType = { [Op.or]: [docType, null] };
    }
    // Sub-agent delegation: same child-session semantics as the POST variant.
    if (parentSessionId) {
      whereClause.parentSessionId = parentSessionId;
    } else {
      whereClause.parentSessionId = { [Op.is]: null };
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

    return { code: 0, data: await attachSubCounts(email, sessions), message: '' };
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
    // Sub-agent delegation: search covers top-level sessions only (children stay
    // folded under their parent in the tree).
    whereClause.parentSessionId = { [Op.is]: null };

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

    // Sub-agent delegation: deleting a parent cascades to its child sessions
    // (design §6.6 — Session/SessionMessage/SessionMemory rows).
    const childRows = await Session.findAll({ where: { email, parentSessionId: id }, attributes: ['id'] });
    const childIds = childRows.map((r) => String(r.getDataValue('id')));
    const allIds = [id, ...childIds];

    await sequelize.transaction(async (t) => {
      await Session.destroy({ where: { id: { [Op.in]: allIds }, email }, transaction: t });
      await SessionMessage.destroy({ where: { sessionId: { [Op.in]: allIds } }, transaction: t });
      await SessionMemory.destroy({ where: { sessionId: { [Op.in]: allIds } }, transaction: t });
      await SessionTree.destroy({ where: { sessionId: { [Op.in]: allIds } }, transaction: t });
      await AgentSubRun.destroy({ where: { email, parentSessionId: id }, transaction: t });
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
      await AgentSubRun.destroy({ where: { email }, transaction: t });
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
    // Sub-agent delegation: child sessions are folded under their parents, not synced
    // as top-level entries.
    whereClause.parentSessionId = { [Op.is]: null };

    const sessions = await Session.findAll({
      where: whereClause,
      order: [['createdAt', 'DESC']],
    });

    return { code: 0, data: sessions.map(toLightweight), message: '' };
  });

  // GET /api/history/sub_runs?parentSessionId=... — delegated sub-agent runs of
  // one parent session (conversation-tree badges: agent name, task, status,
  // summary; avoids the tree UI doing repeated lookupRun probes).
  fastify.get('/sub_runs', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { parentSessionId } = request.query as any;
    if (!parentSessionId) {
      return reply.code(400).send({ code: 400, data: null, message: 'parentSessionId is required' });
    }
    const parent = await Session.findOne({ where: { id: parentSessionId, email } });
    if (!parent) {
      return reply.code(404).send({ code: 404, data: null, message: 'Session not found' });
    }
    return { code: 0, data: await listSubRuns(parentSessionId, email), message: '' };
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
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    const sessionData = request.body as any;
    if (!sessionData.id) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing session id' });
    }

    try {
      return await syncSessionRecord(email, sessionData);
    } catch (err) {
      return persistFailure(err);
    }
  });

  // POST /api/history/upsert_messages — Append/upsert messages for a session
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

  // POST /api/history/delete_message — Hard-delete a single message by its _id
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

  // POST /api/history/upsert_memory — Replace memory for a session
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

  // POST /api/history/save_tree — Upsert the conversation tree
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