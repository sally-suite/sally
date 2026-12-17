import { FastifyInstance } from 'fastify';
import { Op } from 'sequelize';
import User from '../models/users';
import Session from '../models/sessions';
import SessionMessage from '../models/session_messages';
import Models from '../models/user_models';
import Providers from '../models/user_providers';
import { findUserByEmail, createUserWithPassword, hashPassword } from '../service/local-auth';
import { getGlobalRunStats } from '../services/agent-loop/manager';

/**
 * Admin user-management + stats routes. Registered inside the admin plugin so
 * they inherit the /api/admin/* isAdmin guard (see routes/admin.ts).
 */
export async function registerAdminUserRoutes(fastify: FastifyInstance) {
  // POST /api/admin/users - paginated list users (exclude passwordHash)
  fastify.post('/users', async (request) => {
    const body = (request.body as any) || {};
    const keyword = (body.keyword || '').toString().trim();
    const offset = Math.max(0, Number(body.offset) || 0);
    const limit = Math.min(Math.max(1, Number(body.limit) || 20), 100);
    const role = body.role;
    const where: any = {};
    if (role === 'admin') {
      where.isAdmin = true;
    } else if (role === 'user') {
      where.isAdmin = false;
    }
    if (keyword) {
      where[Op.or] = [
        { email: { [Op.like]: '%' + keyword + '%' } },
        { name: { [Op.like]: '%' + keyword + '%' } },
      ];
    }
    const { rows, count } = await User.findAndCountAll({
      where,
      attributes: { exclude: ['passwordHash'] },
      order: [['createdAt', 'DESC']],
      limit,
      offset,
    });
    return { code: 0, data: { list: rows, total: count }, message: '' };
  });
  fastify.get('/users', async () => ({ code: 0, data: [], message: '' }));

  // POST /api/admin/users/create
  fastify.post('/users/create', async (request) => {
    const body = (request.body as any) || {};
    const email = (body.email || '').toLowerCase().trim();
    const password = body.password;
    if (!email || !password) {
      return { code: 1, data: null, message: 'Email and password are required' };
    }
    if (await findUserByEmail(email)) {
      return { code: 1, data: null, message: 'User already exists' };
    }
    const user = await createUserWithPassword(email, password, {
      name: body.name || email,
      isAdmin: !!body.isAdmin,
    });
    if (body.enabled === false) {
      await user.update({ enabled: false });
    }
    return { code: 0, data: { id: user.id, email: user.email }, message: 'Created' };
  });
  fastify.get('/users/create', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/users/update
  fastify.post('/users/update', async (request) => {
    const body = (request.body as any) || {};
    const id = body.id;
    if (!id) return { code: 1, data: null, message: 'id is required' };
    const user = await User.findByPk(id);
    if (!user) return { code: 1, data: null, message: 'User not found' };
    const update: any = {};
    if (typeof body.name === 'string') update.name = body.name;
    if (typeof body.isAdmin === 'boolean') update.isAdmin = body.isAdmin;
    if (typeof body.enabled === 'boolean') update.enabled = body.enabled;
    if (body.password) update.passwordHash = await hashPassword(body.password);
    if (Object.keys(update).length) await user.update(update);
    return { code: 0, data: { id: user.id, email: user.email }, message: 'Updated' };
  });
  fastify.get('/users/update', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/users/remove
  fastify.post('/users/remove', async (request) => {
    const body = (request.body as any) || {};
    const id = body.id;
    if (!id) return { code: 1, data: null, message: 'id is required' };
    const user = await User.findByPk(id);
    if (!user) return { code: 1, data: null, message: 'User not found' };
    if (user.email === request.userEmail) {
      return { code: 1, data: null, message: 'Cannot remove yourself' };
    }
    await user.destroy();
    return { code: 0, data: 1, message: 'Deleted' };
  });
  fastify.get('/users/remove', async () => ({ code: 0, data: null, message: '' }));

  // GET /api/admin/stats
  fastify.get('/stats', async () => {
    const [users, admins, sessions, messages, models, providers, runStats] = await Promise.all([
      User.count(),
      User.count({ where: { isAdmin: true } }),
      Session.count(),
      SessionMessage.count(),
      Models.count(),
      Providers.count(),
      getGlobalRunStats(),
    ]);
    return {
      code: 0,
      data: { users, admins, sessions, messages, models, providers, ...runStats },
      message: '',
    };
  });
}
