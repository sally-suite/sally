import { FastifyInstance } from 'fastify';
import { Op } from 'sequelize';
import sequelize from '../models/db';
import Session from '../models/sessions';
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
import { localDeskRecordEmail } from '../utils/local-data-scope';

/** Convert a PersistError into the route's {code,data,message} shape. */
const persistFailure = (err: unknown) => {
  if (err instanceof PersistError) {
    return { code: err.statusCode, data: null, message: err.message };
  }
  throw err;
};

/**
 * Sub-agent delegation (design §6.6): attach each top-level session's child-session
 * count so the tree UI knows which rows are expandable without N sub_runs
 * probes. One grouped query per list call.
 */
async function attachSubCounts(sessions: any[]): Promise<any[]> {
  const ids = sessions.map((s) => (s.toJSON ? s.toJSON() : s).id);
  if (!ids.length) return sessions;
  const groups: any[] = await Session.findAll({
    where: { parentSessionId: { [Op.in]: ids } },
    attributes: ['parentSessionId', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
    group: ['parentSessionId'],
    raw: true,
  });
  const counts = new Map(groups.map((g) => [String(g.parentSessionId), Number(g.count)]));
  return sessions.map((s) => ({
    ...(s.toJSON ? s.toJSON() : s),
    subCount: counts.get(String((s.toJSON ? s.toJSON() : s).id)) ?? 0,
  }));
}


export async function historyRoutes(fastify: FastifyInstance) {
  const recordEmail = () => localDeskRecordEmail();

  // POST /api/history/save_session — Create or update a session
  fastify.post('/save_session', async (request, reply) => {
    const sessionData = request.body as any;
    if (!sessionData.id) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing session id' });
    }

    try {
      return await saveSessionRecord(recordEmail(), sessionData);
    } catch (err) {
      return persistFailure(err);
    }
  });

  // GET /api/history/get_session/:id
  // Note: the shared `gen` client sends GET params as a query string (it does
  // NOT substitute `:id`), so requests arrive as `/get_session/:id?id=<real>`.
  // Accept the id from the query as well as the path param.
  fastify.get('/get_session/:id', async (request, reply) => {
    const { id: paramId } = request.params as any;
    const queryId = (request.query as any)?.id;
    const id = (paramId && paramId !== ':id') ? paramId : queryId;
    if (!id) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing session id' });
    }
    const session = await Session.findByPk(String(id));
    if (!session) {
      return reply.code(404).send({ code: 404, data: null, message: 'Session not found' });
    }

    return { code: 0, data: session, message: '' };
  });

  // POST /api/history/get_sessions — Paginated session list
  // Sub-agent delegation: synthetic child sessions are folded under their
  // parents (never listed top-level); each row carries its subCount.
  fastify.post('/get_sessions', async (request) => {
    const { offset = 0, limit = 20, projectId } = request.body as any;

    const whereClause: any = { parentSessionId: { [Op.is]: null } };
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

    return { code: 0, data: await attachSubCounts(sessions), message: '' };
  });

  // GET /api/history/get_sessions — Also support GET
  fastify.get('/get_sessions', async (request) => {
    const { offset = 0, limit = 20, projectId } = request.query as any;

    const whereClause: any = { parentSessionId: { [Op.is]: null } };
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

    return { code: 0, data: await attachSubCounts(sessions), message: '' };
  });

  // POST /api/history/search_sessions — Search sessions by keyword
  fastify.post('/search_sessions', async (request) => {
    const { keyword = '', field = 'input', projectId } = request.body as any;

    const whereClause: any = { parentSessionId: { [Op.is]: null } };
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
    const { id } = request.body as any;
    if (!id) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing session id' });
    }

    // Sub-agent delegation: deleting a parent cascades to its child sessions
    // and the agent_sub_runs index rows (design §6.6).
    const childRows = await Session.findAll({ where: { parentSessionId: id }, attributes: ['id'] });
    const childIds = childRows.map((r) => String(r.getDataValue('id')));
    const allIds = [id, ...childIds];

    await Session.destroy({ where: { id: { [Op.in]: allIds } } });
    await AgentSubRun.destroy({ where: { parentSessionId: id } });
    return { code: 0, data: null, message: 'Session deleted' };
  });

  // POST /api/history/clear_sessions — Clear all sessions for the user
  fastify.post('/clear_sessions', async () => {
    await Session.destroy({ where: {} });
    await AgentSubRun.destroy({ where: {} });
    return { code: 0, data: null, message: 'All sessions cleared' };
  });

  // GET /api/history/get_all_sessions — Get all sessions (for internal use / sync)
  fastify.get('/get_all_sessions', async () => {
    const sessions = await Session.findAll({
      // Sub-agent delegation: child sessions are folded under their parents,
      // not synced as top-level entries.
      where: { parentSessionId: { [Op.is]: null } },
      order: [['createdAt', 'DESC']],
    });

    return { code: 0, data: sessions, message: '' };
  });

  // GET /api/history/sub_runs?parentSessionId=... — delegated sub-agent runs of
  // one parent session (conversation-tree badges: agent name, task, status,
  // summary; avoids the tree UI doing repeated isRunning probes).
  fastify.get('/sub_runs', async (request, reply) => {
    const { parentSessionId } = request.query as any;
    if (!parentSessionId) {
      return reply.code(400).send({ code: 400, data: null, message: 'parentSessionId is required' });
    }
    const parent = await Session.findByPk(parentSessionId);
    if (!parent) {
      return reply.code(404).send({ code: 404, data: null, message: 'Session not found' });
    }
    // 与 agent-loop 路由同源的身份：auth hook 保证 /api/* 一定有 userEmail
    // （免费本地模式回落 LOCAL_USER），与 agent_sub_runs.email 写入口径一致。
    const email = (request as any).userEmail as string | undefined;
    return { code: 0, data: await listSubRuns(parentSessionId, email ?? ''), message: '' };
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
    const sessionData = request.body as any;
    if (!sessionData.id) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing session id' });
    }

    return await syncSessionRecord(recordEmail(), sessionData);
  });

  // POST /api/history/upsert_messages — append/upsert messages, merge by `_id`
  fastify.post('/upsert_messages', async (request, reply) => {
    const { sessionId, messages: incoming } = request.body as any;
    if (!sessionId) return reply.code(400).send({ code: 400, data: null, message: 'Missing sessionId' });

    try {
      return await upsertSessionMessages(recordEmail(), sessionId, incoming);
    } catch (err) {
      return persistFailure(err);
    }
  });

  // POST /api/history/delete_message — remove one message by its `_id`
  fastify.post('/delete_message', async (request, reply) => {
    const { sessionId, id } = request.body as any;
    if (!sessionId || !id) {
      return reply.code(400).send({ code: 400, data: null, message: 'Missing sessionId or id' });
    }

    try {
      return await deleteSessionMessage(recordEmail(), sessionId, id);
    } catch (err) {
      return persistFailure(err);
    }
  });

  // POST /api/history/upsert_memory — replace memory for a session
  fastify.post('/upsert_memory', async (request, reply) => {
    const { sessionId, memory } = request.body as any;
    if (!sessionId) return reply.code(400).send({ code: 400, data: null, message: 'Missing sessionId' });

    try {
      return await upsertSessionMemory(recordEmail(), sessionId, memory);
    } catch (err) {
      return persistFailure(err);
    }
  });

  // POST /api/history/save_tree — upsert the conversation tree
  fastify.post('/save_tree', async (request, reply) => {
    const { sessionId, tree } = request.body as any;
    if (!sessionId) return reply.code(400).send({ code: 400, data: null, message: 'Missing sessionId' });

    try {
      return await saveSessionTree(recordEmail(), sessionId, tree);
    } catch (err) {
      return persistFailure(err);
    }
  });
}