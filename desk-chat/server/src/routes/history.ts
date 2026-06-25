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
      pinned: sessionData.pinned !== undefined ? sessionData.pinned : (existing?.getDataValue('pinned') || false),
      tree: sessionData.tree || null,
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
}