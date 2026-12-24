import { FastifyInstance } from 'fastify';
import { Op, fn, col } from 'sequelize';
import AuditLog from '../models/audit_logs';

/**
 * Admin audit-log query routes. Registered inside the admin plugin so they
 * inherit the /api/admin/* isAdmin guard (see routes/admin.ts).
 *
 * Audit logs are append-only: read-only endpoints, no update/delete APIs.
 */
export async function registerAdminAuditLogRoutes(fastify: FastifyInstance) {
  // POST /api/admin/audit-logs/list — paginated, filterable audit log list
  fastify.post('/audit-logs/list', async (request) => {
    const body = (request.body as any) || {};
    const email = (body.email || '').toString().trim();
    const module = (body.module || '').toString().trim();
    const keyword = (body.keyword || '').toString().trim();
    const successOnly = body.successOnly === true || body.successOnly === 'true';
    const failedOnly = body.failedOnly === true || body.failedOnly === 'true';
    const startDate = (body.startDate || '').toString().trim();
    const endDate = (body.endDate || '').toString().trim();
    const offset = Math.max(0, Number(body.offset) || 0);
    const limit = Math.min(Math.max(1, Number(body.limit) || 20), 200);

    const where: any = {};
    if (email) where.email = { [Op.like]: `%${email}%` };
    if (module) where.module = module;
    if (successOnly && !failedOnly) where.success = true;
    if (failedOnly) where.success = false;
    if (keyword) {
      where[Op.or] = [
        { action: { [Op.like]: `%${keyword}%` } },
        { path: { [Op.like]: `%${keyword}%` } },
        { requestBody: { [Op.like]: `%${keyword}%` } },
      ];
    }
    /**
     * 解析日期过滤边界。兼容两种输入：
     *  - "YYYY-MM-DD"           → 按服务器本地时区补当天起止
     *  - 带时区的完整 ISO 时间戳 → 直接使用（前端 toISOString() 的本地日边界）
     * 无法解析时返回 null（该边界被忽略，而不是拼出 Invalid Date）。
     */
    function parseDateBoundary(value: string, endOfDay: boolean): Date | null {
      if (!value) return null;
      const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
      const d = dateOnly
        ? new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`)
        : new Date(value);
      return Number.isNaN(d.getTime()) ? null : d;
    }

    const startAt = parseDateBoundary(startDate, false);
    const endAt = parseDateBoundary(endDate, true);
    const timeRange: any = {};
    // 注意：不能用 Object.keys(timeRange) 判断 —— Op.gte/Op.lte 是 Symbol，
    // Object.keys 只返回字符串 key，会导致日期条件被静默丢弃。
    if (startAt) timeRange[Op.gte] = startAt;
    if (endAt) timeRange[Op.lte] = endAt;
    if (startAt || endAt) where.createdAt = timeRange;

    const { rows, count } = await AuditLog.findAndCountAll({
      where,
      order: [['createdAt', 'DESC'], ['id', 'DESC']],
      limit,
      offset,
    });

    return { code: 0, data: { list: rows, total: count }, message: '' };
  });

  fastify.get('/audit-logs/list', async () => ({ code: 0, data: { list: [], total: 0 }, message: '' }));

  // POST /api/admin/audit-logs/options — distinct operators & modules for filters
  fastify.post('/audit-logs/options', async () => {
    const emailRows: any[] = await AuditLog.findAll({
      attributes: [[fn('DISTINCT', col('email')), 'email']],
      order: [[col('email'), 'ASC']],
      raw: true,
    });
    const moduleRows: any[] = await AuditLog.findAll({
      attributes: [[fn('DISTINCT', col('module')), 'module']],
      order: [[col('module'), 'ASC']],
      raw: true,
    });
    return {
      code: 0,
      data: {
        emails: emailRows.map((r) => r.email).filter(Boolean),
        modules: moduleRows.map((r) => r.module).filter(Boolean),
      },
      message: '',
    };
  });

  fastify.get('/audit-logs/options', async () => ({ code: 0, data: { emails: [], modules: [] }, message: '' }));
}
