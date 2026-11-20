import { FastifyInstance } from 'fastify';
import { iniDatabase } from '../service/database';
import { getAccessKey } from '../service/access';
import { verifyLicense, getLicenseVersion } from '../utils/license';
import { SYSTEM_ACTIVATION_KEY } from '../plugins/auth';
import { registerAdminModelRoutes } from './admin-models';
import { registerAdminImageModelRoutes } from './admin-image-models';
import { registerAdminUserPromptRoutes } from './admin-user-prompts';
import { registerAdminMCPRoutes } from './admin-mcp';
import { registerAdminToolRoutes } from './admin-tools';
import { registerAdminErrorLogRoutes } from './admin-error-logs';
import { getUsageStats, getUsageLogs } from '../service/usage';

/**
 * 桌面版管理后台路由（/api/admin/*）。
 *
 * 桌面版为单用户本机场景：服务只监听本机回环地址，不做 admin 登录鉴权。
 * 非 production 下 web-admin 相关 API（含 /api/models/*）可跳过系统激活（见 plugins/auth.ts）；
 * production 仍依赖 license / 企业会话。本地也可设 SKIP_API_AUTH=true 强制跳过。
 */
export async function adminRoutes(fastify: FastifyInstance) {
  await registerAdminModelRoutes(fastify);
  await registerAdminImageModelRoutes(fastify);
  await registerAdminUserPromptRoutes(fastify);
  await registerAdminMCPRoutes(fastify);
  await registerAdminToolRoutes(fastify);
  await registerAdminErrorLogRoutes(fastify);

  // POST /api/admin/check_state — 桌面版本地许可状态
  // POST /api/admin/check_state — 桌面版本地许可状态
  fastify.post('/check_state', async () => {
    await iniDatabase();
    const token = await getAccessKey(SYSTEM_ACTIVATION_KEY);
    if (!token) {
      return { code: 401, data: '', message: 'access key error' };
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
        message: '',
      };
    }
    return { code: 401, data: '', message: result.reason };
  });

  fastify.get('/check_state', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/admin/initialize
  fastify.post('/initialize', async () => ({ code: 0, data: null, message: '' }));

  fastify.get('/initialize', async () => ({ code: 0, data: null, message: '' }));

  // ── 用量统计 ─────────────────────────────────────────────

  // POST /api/admin/usage — 最近 N 天的 token 用量聚合（本地单用户）
  fastify.post('/usage', async (request) => {
    const body = (request.body as any) || {};
    const days = Math.min(Math.max(1, Number(body.days) || 30), 365);
    const stats = await getUsageStats(days);
    return { code: 0, data: stats, message: '' };
  });

  fastify.get('/usage', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/usage/logs — 最近用量明细（分页）
  fastify.post('/usage/logs', async (request) => {
    const body = (request.body as any) || {};
    const { offset = 0, limit = 50 } = body;
    const logs = await getUsageLogs(offset, limit);
    return { code: 0, data: logs, message: '' };
  });

  fastify.get('/usage/logs', async () => ({ code: 0, data: null, message: '' }));
}

