import { FastifyInstance } from 'fastify';
import { Op, fn, col } from 'sequelize';
import Session from '../models/sessions';
import SessionMessage from '../models/session_messages';
import SessionMemory from '../models/session_memory';
import SessionTree from '../models/session_trees';
import SessionLlmCall from '../models/session_llm_calls';

/** Parse a string field that may hold JSON. */
const safeJson = (v: any): any => {
  if (!v) return v;
  try {
    return typeof v === 'string' ? JSON.parse(v) : v;
  } catch {
    return v;
  }
};

/** Build a lightweight list item (no full message/memory/tree payloads). */
function toLightweight(session: any) {
  const data = session.toJSON ? session.toJSON() : session;
  return {
    id: data.id,
    email: data.email,
    agent: data.agent || '',
    model: data.model || '',
    input: data.input || '',
    source: data.source || 'chat',
    docId: data.docId || null,
    docName: data.docName || null,
    pinned: data.pinned || false,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

/**
 * Build a full session detail from the split tables (messages / memory / tree).
 * Admin version — unlike the user-scoped history.ts builder, it does not filter
 * by email and includes the owner email in the payload.
 */
async function buildSessionDetail(session: any): Promise<any> {
  const data = session.toJSON ? session.toJSON() : session;
  const id = data.id;

  const msgRows = await SessionMessage.findAll({
    where: { sessionId: id, isDeleted: false },
    order: [['seq', 'ASC'], ['id', 'ASC']],
  });
  let messages = msgRows.map((r) => r.getDataValue('content')).filter(Boolean);
  if (!messages.length && data.messages) messages = safeJson(data.messages);

  const memRows = await SessionMemory.findAll({
    where: { sessionId: id },
    order: [['seq', 'ASC']],
  });
  let memory = memRows.map((r) => r.getDataValue('value')).filter(Boolean);
  if (!memory.length && data.memory) memory = safeJson(data.memory);

  let tree = (await SessionTree.findByPk(id))?.getDataValue('tree') ?? null;
  if (!tree && data.tree) tree = safeJson(data.tree);

  return {
    id,
    email: data.email,
    agent: data.agent,
    model: data.model,
    input: data.input,
    source: data.source || 'chat',
    messages,
    memory,
    tree,
    tasks: safeJson(data.tasks),
    projectId: data.projectId,
    docId: data.docId || null,
    docName: data.docName || null,
    pinned: data.pinned,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

/**
 * Admin session-log routes. Registered inside the admin plugin so they inherit
 * the /api/admin/* isAdmin guard (see routes/admin.ts).
 */
export async function registerAdminSessionRoutes(fastify: FastifyInstance) {
  // POST /api/admin/sessions/list — paginated, filterable list of all sessions
  fastify.post('/sessions/list', async (request) => {
    const body = (request.body as any) || {};
    const email = (body.email || '').toString().trim();
    const model = (body.model || '').toString().trim();
    const source = (body.source || '').toString().trim();
    const keyword = (body.keyword || '').toString().trim();
    const docName = (body.docName || '').toString().trim();
    const offset = Math.max(0, Number(body.offset) || 0);
    const limit = Math.min(Math.max(1, Number(body.limit) || 20), 200);

    const where: any = {};
    if (email) where.email = { [Op.like]: `%${email}%` };
    if (model) where.model = model;
    if (source === '__non_chat__') where.source = { [Op.and]: [{ [Op.ne]: 'chat' }, { [Op.ne]: null }] };
    else if (source) where.source = source;
    if (keyword) where.input = { [Op.like]: `%${keyword}%` };
    if (docName) where.docName = { [Op.like]: `%${docName}%` };

    const { rows, count } = await Session.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit,
      offset,
    });

    const ids = rows.map((r) => r.getDataValue('id'));
    const list: any[] = rows.map(toLightweight);

    // Attach message / memory counts for the current page.
    if (ids.length) {
      const msgCounts: Record<string, number> = {};
      const msgRows = await SessionMessage.findAll({
        where: { sessionId: { [Op.in]: ids }, isDeleted: false },
        attributes: [[col('session_id'), 'sessionId'], [fn('COUNT', col('id')), 'count']],
        group: [col('session_id')],
        raw: true,
      });
      (msgRows as any[]).forEach((r: any) => {
        msgCounts[r.sessionId] = Number(r.count) || 0;
      });

      const memCounts: Record<string, number> = {};
      const memRows = await SessionMemory.findAll({
        where: { sessionId: { [Op.in]: ids } },
        attributes: [[col('session_id'), 'sessionId'], [fn('COUNT', col('memory_key')), 'count']],
        group: [col('session_id')],
        raw: true,
      });
      (memRows as any[]).forEach((r: any) => {
        memCounts[r.sessionId] = Number(r.count) || 0;
      });

      for (const item of list) {
        item.messageCount = msgCounts[item.id] ?? 0;
        item.memoryCount = memCounts[item.id] ?? 0;
      }

      // Attach llm-call counts so the list can show e.g. "3 次调用" for
      // non-chat operation sessions.
      const llmCounts: Record<string, number> = {};
      const llmRows = await SessionLlmCall.findAll({
        where: { sessionId: { [Op.in]: ids } },
        attributes: [[col('session_id'), 'sessionId'], [fn('COUNT', col('id')), 'count']],
        group: [col('session_id')],
        raw: true,
      });
      (llmRows as any[]).forEach((r: any) => {
        llmCounts[r.sessionId] = Number(r.count) || 0;
      });
      for (const item of list) {
        item.llmCallCount = llmCounts[item.id] ?? 0;
      }
    } else {
      for (const item of list) {
        item.messageCount = 0;
        item.memoryCount = 0;
        item.llmCallCount = 0;
      }
    }

    return { code: 0, data: { list, total: count }, message: '' };
  });

  fastify.get('/sessions/list', async () => ({ code: 0, data: { list: [], total: 0 }, message: '' }));

  // POST /api/admin/sessions/detail — full session detail (messages/memory/tree)
  fastify.post('/sessions/detail', async (request, reply) => {
    const body = (request.body as any) || {};
    const id = (body.id || '').toString();
    if (!id) return reply.code(400).send({ code: 400, data: null, message: 'Missing session id' });

    const session = await Session.findByPk(id);
    if (!session) return reply.code(404).send({ code: 404, data: null, message: 'Session not found' });

    const detail = await buildSessionDetail(session);
    // Attach the raw llm calls of this session so non-chat operations (which
    // have no messages/memory) can be inspected directly in the drawer.
    const llmCallRows = await SessionLlmCall.findAll({
      where: { sessionId: id },
      order: [['createdAt', 'ASC'], ['id', 'ASC']],
      raw: true,
    });
    detail.llmCalls = llmCallRows;
    return { code: 0, data: detail, message: '' };
  });

  fastify.get('/sessions/detail', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/sessions/llm-calls — raw llm calls of one session
  // (session_llm_calls rows: full request snapshot + response per call).
  fastify.post('/sessions/llm-calls', async (request, reply) => {
    const body = (request.body as any) || {};
    const id = (body.id || '').toString();
    if (!id) return reply.code(400).send({ code: 400, data: null, message: 'Missing session id' });

    const rows = await SessionLlmCall.findAll({
      where: { sessionId: id },
      order: [['createdAt', 'ASC'], ['id', 'ASC']],
      raw: true,
    });
    return { code: 0, data: rows, message: '' };
  });

  // POST /api/admin/sessions/stats — per-day session/message counts for the chart
  fastify.post('/sessions/stats', async (request) => {
    const body = (request.body as any) || {};
    const days = Math.min(Math.max(1, Number(body.days) || 30), 365);
    const model = (body.model || '').toString().trim();
    const email = (body.email || '').toString().trim();

    const sessionWhere: any = {};
    if (model) sessionWhere.model = model;
    if (email) sessionWhere.email = { [Op.like]: `%${email}%` };

    // Start window at midnight of (days - 1) days ago so the generated trend
    // series ends on the current day (otherwise today's partial day is counted
    // in the DB query but dropped from the chart).
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - (days - 1));

    // Sessions per day
    const sessionDay = fn('to_char', col('created_at'), 'YYYY-MM-DD');
    const sessionRows: any[] = await Session.findAll({
      where: { ...sessionWhere, createdAt: { [Op.gte]: since } },
      attributes: [[sessionDay, 'day'], [fn('COUNT', col('id')), 'count']],
      group: [sessionDay],
      order: [[sessionDay, 'ASC']],
      raw: true,
    });

    // Messages per day — 按 memory（发给大模型的原始消息）口径统计。
    // session_memory has no email/model columns, so resolve the set of
    // (filtered) session ids first and restrict by sessionId.
    const msgWhere: any = { createdAt: { [Op.gte]: since } };
    const filteredSessionRows: any[] = await Session.findAll({
      where: { ...sessionWhere, createdAt: { [Op.gte]: since } },
      attributes: ['id'],
      raw: true,
    });
    const filteredIds: string[] = filteredSessionRows.map((r: any) => r.id);
    msgWhere.sessionId = filteredIds.length ? { [Op.in]: filteredIds } : { [Op.in]: [] };

    const msgDay = fn('to_char', col('created_at'), 'YYYY-MM-DD');
    const msgRows: any[] = await SessionMemory.findAll({
      where: msgWhere,
      attributes: [[msgDay, 'day'], [fn('COUNT', col('memory_key')), 'count']],
      group: [msgDay],
      raw: true,
    });

    const sessionMap: Record<string, number> = {};
    sessionRows.forEach((r: any) => { sessionMap[r.day] = Number(r.count) || 0; });
    const msgMap: Record<string, number> = {};
    msgRows.forEach((r: any) => { msgMap[r.day] = Number(r.count) || 0; });

    // Fill a continuous series of days so the bar chart renders cleanly.
    const trend: { day: string; sessions: number; messages: number }[] = [];
    const start = new Date(since);
    start.setHours(0, 0, 0, 0);
    for (let i = 0; i < days; i++) {
      const d = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      trend.push({ day: key, sessions: sessionMap[key] || 0, messages: msgMap[key] || 0 });
    }

    const totalSessions = Object.values(sessionMap).reduce((a, b) => a + b, 0);
    const totalMessages = Object.values(msgMap).reduce((a, b) => a + b, 0);

    return { code: 0, data: { days, totalSessions, totalMessages, trend }, message: '' };
  });

  fastify.get('/sessions/stats', async () => ({ code: 0, data: { days: 0, totalSessions: 0, totalMessages: 0, trend: [] }, message: '' }));

  // POST /api/admin/sessions/options — distinct emails & models for filter dropdowns
  fastify.post('/sessions/options', async () => {
    const emailRows: any[] = await Session.findAll({
      attributes: [[fn('DISTINCT', col('email')), 'email']],
      order: [[col('email'), 'ASC']],
      raw: true,
    });
    const modelRows: any[] = await Session.findAll({
      attributes: [[fn('DISTINCT', col('model')), 'model']],
      where: { model: { [Op.ne]: '' } },
      order: [[col('model'), 'ASC']],
      raw: true,
    });
    const sourceRows: any[] = await SessionLlmCall.findAll({
      attributes: [[fn('DISTINCT', col('source')), 'source']],
      where: { source: { [Op.ne]: 'chat' } },
      order: [[col('source'), 'ASC']],
      raw: true,
    });
    return {
      code: 0,
      data: {
        emails: emailRows.map((r) => r.email).filter(Boolean),
        models: modelRows.map((r) => r.model).filter(Boolean),
        sources: sourceRows.map((r) => r.source).filter(Boolean),
      },
      message: '',
    };
  });

  fastify.get('/sessions/options', async () => ({ code: 0, data: { emails: [], models: [] }, message: '' }));
}

