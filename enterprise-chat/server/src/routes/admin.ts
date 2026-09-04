import { FastifyInstance } from 'fastify';
import { isAdminUser } from '../plugins/auth';
import Config from '../models/config';
import { registerAdminUserRoutes } from './admin-users';
import { registerAdminSkillRoutes } from './admin-skills';
import { registerAdminModelRoutes } from './admin-models';
import { registerAdminSessionRoutes } from './admin-sessions';
import { registerAdminAgentRoutes } from './admin-agents';
import { registerAdminMCPRoutes } from './admin-mcp';
import { registerAdminFormatPresetRoutes } from './admin-format-presets';
import { registerAdminToolRoutes } from './admin-tools';
import { registerAdminUserPromptRoutes } from './admin-user-prompts';
import { getUsageStats, getUsageLogs } from '../service/usage';

export async function adminRoutes(fastify: FastifyInstance) {
  // All /api/admin/* routes require an admin (isAdmin) account.
  fastify.addHook('preHandler', async (request, reply) => {
    if (!isAdminUser(request)) {
      return reply.code(403).send({ code: 403, message: 'Forbidden. Admin access required.' });
    }
  });

  await registerAdminUserRoutes(fastify);
  await registerAdminSkillRoutes(fastify);
  await registerAdminModelRoutes(fastify);
  await registerAdminSessionRoutes(fastify);
  await registerAdminAgentRoutes(fastify);
  await registerAdminMCPRoutes(fastify);
  await registerAdminFormatPresetRoutes(fastify);
  await registerAdminUserPromptRoutes(fastify);
  await registerAdminToolRoutes(fastify);

  // POST /api/admin/check_state
  fastify.post('/check_state', async (request) => {
    return {
      code: 0,
      data: {
        type: 1,
        state: 'active',
        email: request.userEmail,
        version: request.userVersion || 'basic',
        isAdmin: true,
        activationType: 'local',
      },
    };
  });

  fastify.get('/check_state', async () => ({ code: 0, data: '', message: '' }));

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

  // ── Admin Initialize ──────────────────────────────────

  // POST /api/admin/initialize
  fastify.post('/initialize', async () => {
    return { code: 0, data: null, message: '' };
  });

  // GET /api/admin/initialize
  fastify.get('/initialize', async () => {
    return { code: 0, data: null, message: '' };
  });

  // ── Admin Usage Stats ───────────────────────────────

  // POST /api/admin/usage - aggregate token usage over the last N days
  fastify.post('/usage', async (request) => {
    const body = (request.body as any) || {};
    const days = Math.min(Math.max(1, Number(body.days) || 30), 365);
    const stats = await getUsageStats(days);
    return { code: 0, data: stats, message: '' };
  });

  fastify.get('/usage', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/usage/logs - recent usage log rows
  fastify.post('/usage/logs', async (request) => {
    const body = (request.body as any) || {};
    const { offset = 0, limit = 50 } = body;
    const logs = await getUsageLogs(offset, limit);
    return { code: 0, data: logs, message: '' };
  });

  fastify.get('/usage/logs', async () => ({ code: 0, data: null, message: '' }));
}
