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
import { getUsageStats, getUsageLogs, getUsageUsers } from '../service/usage';
import { recordAudit } from '../service/audit-log';
import { registerAdminAuditLogRoutes } from './admin-audit-logs';
import { registerAdminErrorLogRoutes } from './admin-error-logs';

export async function adminRoutes(fastify: FastifyInstance) {
  // All /api/admin/* routes require an admin (isAdmin) account.
  fastify.addHook('preHandler', async (request, reply) => {
    if (!isAdminUser(request)) {
      return reply.code(403).send({ code: 403, message: 'Forbidden. Admin access required.' });
    }
  });

  // ── 审计日志 Hook ─────────────────────────────────────────
  // 所有 /api/admin/* 的非 GET 请求（写操作）统一记录审计日志。
  // 只读的 GET 查询不记录，避免日志爆炸。写库失败不影响业务响应
  // （recordAudit 内部吞异常），且 onResponse 阶段不会改变响应。
  fastify.addHook('onResponse', async (request, reply) => {
    if (request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS') return;
    if (!request.userEmail) return; // 未通过认证的请求（403/401）不记录
    // 登录态校验接口高频调用且无业务意义，跳过。
    if (request.url.endsWith('/check_state')) return;
    await recordAudit({
      email: request.userEmail,
      path: request.url.split('?')[0],
      method: request.method,
      body: request.body,
      ip: (request.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || request.ip,
      userAgent: request.headers['user-agent'] as string,
      status: reply.statusCode,
      success: reply.statusCode < 400,
      durationMs: Math.round(reply.elapsedTime),
    });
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
  await registerAdminAuditLogRoutes(fastify);
  await registerAdminErrorLogRoutes(fastify);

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

  // POST /api/admin/usage - aggregate token usage over the last N days, optionally for one user
  fastify.post('/usage', async (request) => {
    const body = (request.body as any) || {};
    const days = Math.min(Math.max(1, Number(body.days) || 30), 365);
    const email = typeof body.email === 'string' && body.email.trim() ? body.email.trim() : undefined;
    const stats = await getUsageStats(days, email);
    return { code: 0, data: stats, message: '' };
  });

  fastify.get('/usage', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/usage/users - distinct user emails that have usage records
  fastify.post('/usage/users', async () => {
    const users = await getUsageUsers();
    return { code: 0, data: { list: users }, message: '' };
  });

  fastify.get('/usage/users', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/usage/logs - recent usage log rows, optionally filtered by user
  fastify.post('/usage/logs', async (request) => {
    const body = (request.body as any) || {};
    const { offset = 0, limit = 50 } = body;
    const email = typeof body.email === 'string' && body.email.trim() ? body.email.trim() : undefined;
    const logs = await getUsageLogs(offset, limit, email);
    return { code: 0, data: logs, message: '' };
  });

  fastify.get('/usage/logs', async () => ({ code: 0, data: null, message: '' }));
}
