import { FastifyInstance } from 'fastify';
import { Op, fn, col } from 'sequelize';
import ErrorLog from '../models/error_logs';

/**
 * Admin error-log query routes. Registered inside the admin plugin so they
 * inherit the /api/admin/* isAdmin guard (see routes/admin.ts).
 *
 * Error logs are append-only: read-only endpoints, no update/delete APIs.
 */
export async function registerAdminErrorLogRoutes(fastify: FastifyInstance) {
  // POST /api/admin/error-logs/list — paginated, filterable error log list
  fastify.post('/error-logs/list', async (request) => {
    const body = (request.body as any) || {};
    const email = (body.email || '').toString().trim();
    const requestId = (body.requestId || '').toString().trim();
    const keyword = (body.keyword || '').toString().trim();
    const startDate = (body.startDate || '').toString().trim();
    const endDate = (body.endDate || '').toString().trim();
    const offset = Math.max(0, Number(body.offset) || 0);
    const limit = Math.min(Math.max(1, Number(body.limit) || 20), 200);

    const where: any = {};
    if (email) where.email = { [Op.like]: `%${email}%` };
    if (requestId) where.requestId = requestId;
    if (keyword) {
      where[Op.or] = [
        { path: { [Op.like]: `%${keyword}%` } },
        { errorMessage: { [Op.like]: `%${keyword}%` } },
        { errorStack: { [Op.like]: `%${keyword}%` } },
        { requestBody: { [Op.like]: `%${keyword}%` } },
      ];
    }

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
    if (startAt) timeRange[Op.gte] = startAt;
    if (endAt) timeRange[Op.lte] = endAt;
    if (startAt || endAt) where.createdAt = timeRange;

    const { rows, count } = await ErrorLog.findAndCountAll({
      where,
      order: [['createdAt', 'DESC'], ['id', 'DESC']],
      limit,
      offset,
    });

    return { code: 0, data: { list: rows, total: count }, message: '' };
  });

  fastify.get('/error-logs/list', async () => ({ code: 0, data: { list: [], total: 0 }, message: '' }));

  // POST /api/admin/error-logs/options — distinct users & paths for filters
  fastify.post('/error-logs/options', async () => {
    const emailRows: any[] = await ErrorLog.findAll({
      attributes: [[fn('DISTINCT', col('email')), 'email']],
      order: [[col('email'), 'ASC']],
      raw: true,
    });
    const pathRows: any[] = await ErrorLog.findAll({
      attributes: [[fn('DISTINCT', col('path')), 'path']],
      order: [[col('path'), 'ASC']],
      raw: true,
    });
    return {
      code: 0,
      data: {
        emails: emailRows.map((r) => r.email).filter(Boolean),
        paths: pathRows.map((r) => r.path).filter(Boolean),
      },
      message: '',
    };
  });

  fastify.get('/error-logs/options', async () => ({ code: 0, data: { emails: [], paths: [] }, message: '' }));
}