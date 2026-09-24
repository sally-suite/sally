import { FastifyInstance } from 'fastify';
import { iniDatabase } from '../service/database';
import { getAccessKey } from '../service/access';
import { verifyLicense, getLicenseVersion } from '../utils/license';
import { SYSTEM_ACTIVATION_KEY } from '../plugins/auth';
import Models from '../models/user_models';
import Providers from '../models/user_providers';
import Config from '../models/config';
import { resetModelCache } from '../service/model';
import OpenAI from 'openai';

export async function adminRoutes(fastify: FastifyInstance) {
  // POST /api/admin/check_state
  fastify.post('/check_state', async (request, reply) => {
    await iniDatabase();
    const token = await getAccessKey(SYSTEM_ACTIVATION_KEY);
    if (!token) {
      return reply.code(401).send({ code: 401, data: '', message: 'access key error' });
    }
    const result = await verifyLicense(token);
    if (result.valid) {
      return {
        code: 0,
        data: {
          type: 1,
          state: 'paid',
          email: 'anonym@desk.chat',
          version: getLicenseVersion(result.data),
          interval: 'day',
          points: 999999,
          exp: Date.now() + 999999999,
          key: token,
        },
      };
    }
    return reply.code(401).send({ code: 401, message: result.reason });
  });

  fastify.get('/check_state', async () => ({ code: 0, data: '', message: '' }));

  // ── Admin Models ──────────────────────────────────────

  // POST /api/admin/models/get_models
  fastify.post('/models/get_models', async () => {
    const list = await Models.findAll();
    return { code: 0, data: list, message: '' };
  });

  fastify.get('/models/get_models', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/admin/models/add_model
  fastify.post('/models/add_model', async (request) => {
    const body = request.body as any;
    const { id, model, provider, baseUrl, apiKey } = body;

    if (!model) {
      return { code: 1, data: null, message: 'model name is required' };
    }

    let result = null;
    if (id && typeof id === 'number') {
      await Models.update({ model, provider, baseUrl, apiKey }, { where: { id } });
      result = await Models.findByPk(id);
    } else {
      [result] = await Models.findOrCreate({
        where: { provider, email: request.userEmail || '', model, baseUrl, apiKey },
        defaults: { provider, email: request.userEmail || '', model, baseUrl, apiKey },
      });
    }

    return { code: 0, data: result, message: '' };
  });

  fastify.get('/models/add_model', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/admin/models/remove_model
  fastify.post('/models/remove_model', async (request) => {
    const body = request.body as any;
    const { provider, model } = body;

    if (!model) {
      return { code: 0, data: '', message: 'id is required' };
    }

    const deletedRows = await Models.destroy({
      where: { provider, model },
    });

    return { code: 0, data: deletedRows, message: 'delete success' };
  });

  fastify.get('/models/remove_model', async () => ({ code: 0, data: '', message: '' }));

  // ── Admin Config ──────────────────────────────────────

  // GET /api/admin/config?name=xxx
  fastify.get('/config', async (request) => {
    try {
      const { name } = request.query as any;
      const config = await Config.findOne({ where: { name } });
      return { code: 0, data: config };
    } catch (error) {
      return { code: 1, message: 'Failed to get config' };
    }
  });

  // POST /api/admin/config
  fastify.post('/config', async (request) => {
    try {
      const body = request.body as any;
      const { name, value } = body;

      if (!name || !value) {
        return { code: 1, message: 'Name and value are required' };
      }

      const config = await Config.findOne({ where: { name } });
      if (config) {
        await config.update({ value }, { where: { name } });
        return { code: 0, data: config };
      } else {
        const newConfig = await Config.create({ name, value });
        return { code: 0, data: newConfig };
      }
    } catch (error) {
      return { code: 1, message: 'Failed to create config' };
    }
  });

  // ── Admin Agents ──────────────────────────────────────

  // POST /api/admin/agents/get_agents
  fastify.post('/agents/get_agents', async () => {
    return { code: 0, data: [], message: '' };
  });

  fastify.get('/agents/get_agents', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/admin/agents/add_agent
  fastify.post('/agents/add_agent', async () => {
    return { code: 0, data: null, message: '' };
  });

  fastify.get('/agents/add_agent', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/admin/agents/remove_agent
  fastify.post('/agents/remove_agent', async () => {
    return { code: 0, data: null, message: '' };
  });

  fastify.get('/agents/remove_agent', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/admin/agents/update_agent
  fastify.post('/agents/update_agent', async () => {
    return { code: 0, data: null, message: '' };
  });

  fastify.get('/agents/update_agent', async () => ({ code: 0, data: '', message: '' }));

  // ── Admin Initialize ──────────────────────────────────

  // POST /api/admin/initialize
  fastify.post('/initialize', async () => {
    return { code: 0, data: null, message: '' };
  });

  // GET /api/admin/initialize
  fastify.get('/initialize', async () => {
    return { code: 0, data: null, message: '' };
  });
}
