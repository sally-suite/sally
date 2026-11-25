import { FastifyInstance } from 'fastify';
import axios from 'axios';
import { isAdminUser } from '../plugins/auth';
import Config from '../models/config';
import { registerAdminUserRoutes } from './admin-users';
import { registerAdminSkillRoutes } from './admin-skills';
import { registerAdminModelRoutes } from './admin-models';
import { registerAdminImageModelRoutes } from './admin-image-models';
import { registerAdminSessionRoutes } from './admin-sessions';
import { registerAdminAgentRoutes } from './admin-agents';
import { registerAdminMCPRoutes } from './admin-mcp';
import { registerAdminFormatPresetRoutes } from './admin-format-presets';
import { registerAdminToolRoutes } from './admin-tools';
import { registerAdminUserPromptRoutes } from './admin-user-prompts';
import { getUsageStats, getUsageLogs, getUsageUsers } from '../service/usage';
import { escapeHtml } from '../service/notification-dispatcher';
import { recordAudit } from '../service/audit-log';
import {
  getOnlyOfficeConfig,
  getOnlyOfficeStoredConfig,
  saveOnlyOfficeStoredConfig,
  type OnlyOfficeEdition,
  type OnlyOfficeStoredConfig,
} from '../utils/onlyoffice-config';
import { registerAdminAuditLogRoutes } from './admin-audit-logs';
import { registerAdminErrorLogRoutes } from './admin-error-logs';
import {
  SMTP_CONFIG_NAME,
  EMAIL_ENABLED_CONFIG_NAME,
  ISmtpConfig,
  getSmtpConfig,
  saveSmtpConfig,
  isEmailChannelEnabled,
  sendEmail,
} from '../service/email-sender';
import { setConfig } from '../service/config';
import {
  getEmailSubjectPrefix,
  saveEmailSubjectPrefix,
} from '../service/email-sender';

/** SMTP 密码在 API 响应/审计日志中的掩码 */
const MASKED_PASSWORD = '******';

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
  await registerAdminImageModelRoutes(fastify);
  await registerAdminSessionRoutes(fastify);
  await registerAdminAgentRoutes(fastify);
  await registerAdminMCPRoutes(fastify);
  await registerAdminFormatPresetRoutes(fastify);
  await registerAdminUserPromptRoutes(fastify);
  await registerAdminToolRoutes(fastify);
  await registerAdminAuditLogRoutes(fastify);
  await registerAdminErrorLogRoutes(fastify);

  // ── OnlyOffice 集成配置 ─────────────────────────────────────
  // GET /api/admin/onlyoffice/config — raw stored values ('' = env in effect)
  fastify.get('/onlyoffice/config', async () => {
    const stored = await getOnlyOfficeStoredConfig();
    const effective = await getOnlyOfficeConfig();
    return {
      code: 0,
      data: {
        stored,
        effective: {
          edition: effective.edition as OnlyOfficeEdition,
          publicUrl: effective.publicUrl,
          internalUrl: effective.internalUrl,
          dsInternalUrl: effective.dsInternalUrl,
          jwtEnabled: effective.jwtEnabled,
          collaboration: effective.collaboration,
          // Never echo the secret back to the client; expose whether it exists.
          jwtSecretSet: Boolean(effective.jwtSecret),
        },
      },
      message: '',
    };
  });

  // PUT /api/admin/onlyoffice/config — save admin-configured values
  fastify.put('/onlyoffice/config', async (request, reply) => {
    const body = (request.body || {}) as Partial<OnlyOfficeStoredConfig> & {
      clearJwtSecret?: boolean;
    };
    const edition = (body.edition || '').trim().toLowerCase();
    if (edition && edition !== 'developer' && edition !== 'enterprise' && edition !== 'community') {
      return reply.code(400).send({ code: 400, message: 'edition must be developer or enterprise' });
    }
    const patch: Partial<OnlyOfficeStoredConfig> & { clearJwtSecret?: boolean } = {};
    if (edition) patch.edition = edition;
    if (typeof body.publicUrl === 'string') patch.publicUrl = body.publicUrl;
    if (typeof body.internalUrl === 'string') patch.internalUrl = body.internalUrl;
    if (typeof body.dsInternalUrl === 'string') patch.dsInternalUrl = body.dsInternalUrl;
    if (typeof body.jwtEnabled === 'string') patch.jwtEnabled = body.jwtEnabled;
    if (typeof body.collaboration === 'string') patch.collaboration = body.collaboration;
    if (typeof body.jwtSecret === 'string' && body.jwtSecret.trim() && body.jwtSecret !== MASKED_PASSWORD) {
      patch.jwtSecret = body.jwtSecret;
    }
    if (body.clearJwtSecret === true) patch.jwtSecret = '';
    await saveOnlyOfficeStoredConfig(patch);
    const effective = await getOnlyOfficeConfig();
    return {
      code: 0,
      data: {
        edition: effective.edition as OnlyOfficeEdition,
        jwtSecretSet: Boolean(effective.jwtSecret),
      },
      message: 'saved',
    };
  });

  // POST /api/admin/onlyoffice/test — probe DS healthcheck + app→DS reachability
  fastify.post('/onlyoffice/test', async (request) => {
    const { target } = (request.body || {}) as { target?: string };
    const cfg = await getOnlyOfficeConfig();
    const results: {
      publicUrl: { ok: boolean; detail: string };
      dsInternalUrl?: { ok: boolean; detail: string };
    } = {
      publicUrl: { ok: false, detail: '' },
    };
    const probe = async (base: string) => {
      try {
        const res = await axios.get(`${base.replace(/\/+$/, '')}/healthcheck`, { timeout: 8000 });
        return { ok: res.status === 200 && String(res.data).trim() === 'true', detail: `HTTP ${res.status}` };
      } catch (e: any) {
        return { ok: false, detail: e?.message || String(e) };
      }
    };
    results.publicUrl = await probe(target?.trim() || cfg.publicUrl);
    if (!target?.trim() || target.trim().replace(/\/+$/, '') !== cfg.publicUrl) {
      results.dsInternalUrl = await probe(cfg.dsInternalUrl || cfg.publicUrl);
    }
    const ok = results.publicUrl.ok && (results.dsInternalUrl ? results.dsInternalUrl.ok : true);
    // Always code:0 — callers inspect data.ok so test failures still show details
    // (request() throws on non-zero codes and would drop the result payload).
    return {
      code: 0,
      data: { ok, ...results },
      message: ok ? 'connected' : 'connection failed',
    };
  });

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

  // ── Admin Email (SMTP) Config ─────────────────────────

  // GET /api/admin/email-config — 读取邮件通知配置（密码脱敏）
  fastify.get('/email-config', async () => {
    try {
      const [smtpRaw, enabled, subjectPrefix] = await Promise.all([
        Config.findOne({ where: { name: SMTP_CONFIG_NAME } }),
        isEmailChannelEnabled(),
        getEmailSubjectPrefix(),
      ]);
      let smtp: any = null;
      try {
        smtp = smtpRaw ? JSON.parse(smtpRaw.value) : null;
      } catch {
        smtp = null;
      }
      return {
        code: 0,
        data: {
          enabled,
          subjectPrefix,
          smtp: smtp
            ? { ...smtp, pass: smtp.pass ? MASKED_PASSWORD : '' }
            : { host: '', port: 25, secure: false, user: '', pass: '', from: '' },
          hasPassword: Boolean(smtp?.pass),
        },
      };
    } catch (error: any) {
      return { code: 1, message: error?.message || 'Failed to load email config' };
    }
  });

  // POST /api/admin/email-config — 保存邮件通知配置（pass 为掩码时保留原值）
  fastify.post('/email-config', async (request) => {
    try {
      const body = (request.body || {}) as any;
      const enabled = body.enabled !== false;
      const smtpIn = body.smtp || {};

      const host = String(smtpIn.host || '').trim();
      const from = String(smtpIn.from || '').trim();
      if (enabled && (!host || !from)) {
        return { code: 1, message: 'SMTP host and from address are required' };
      }

      const port = Math.min(Math.max(1, Number(smtpIn.port) || 25), 65535);
      const pass = smtpIn.pass && smtpIn.pass !== MASKED_PASSWORD ? String(smtpIn.pass) : undefined;

      const existing = await (async () => {
        try {
          return await getSmtpConfig();
        } catch {
          return null;
        }
      })();

      const smtp: ISmtpConfig = {
        host,
        port,
        secure: Boolean(smtpIn.secure),
        user: String(smtpIn.user || '').trim() || undefined,
        // 前端未改密码时保留原值
        pass: pass !== undefined ? pass : existing?.pass,
        from,
      };

      // 关闭渠道也保留 SMTP 配置，方便下次开启；开关单独写
      await saveSmtpConfig(smtp);
      await setConfig(EMAIL_ENABLED_CONFIG_NAME, enabled ? 'true' : 'false');

      // 主题前缀（可选）
      const subjectPrefix = String(body.subjectPrefix || '').trim();
      await saveEmailSubjectPrefix(subjectPrefix);

      // 审计日志脱敏（onResponse hook 会记录 request.body）
      const auditBody = (request.body || {}) as any;
      if (auditBody.smtp) auditBody.smtp.pass = MASKED_PASSWORD;

      return { code: 0, data: { ok: true } };
    } catch (error: any) {
      return { code: 1, message: error?.message || 'Failed to save email config' };
    }
  });

  // POST /api/admin/email-config/test — 发送测试邮件
  fastify.post('/email-config/test', async (request) => {
    try {
      const body = (request.body || {}) as any;
      const to = String(body.to || '').trim();
      if (!to) {
        return { code: 1, message: 'Recipient email is required' };
      }
      const prefix = await getEmailSubjectPrefix();
      const info = await sendEmail({
        to,
        subject: `【${prefix}】测试邮件`,
        html: `<p>这是一封来自 ${escapeHtml(prefix)} 管理后台的测试邮件，收到即说明 SMTP 配置生效。</p>`,
        text: `这是一封来自 ${prefix} 管理后台的测试邮件，收到即说明 SMTP 配置生效。`,
      });
      return { code: 0, data: { messageId: info.messageId } };
    } catch (error: any) {
      return { code: 1, message: error?.message || 'Failed to send test email' };
    }
  });
}
