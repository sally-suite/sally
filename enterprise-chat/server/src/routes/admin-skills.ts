import { FastifyInstance } from 'fastify';
import { Op } from 'sequelize';
import UserSkill from '../models/user_skills';

/**
 * Admin skill-management routes. Registered inside the admin plugin so they
 * inherit the /api/admin/* isAdmin guard (see routes/admin.ts).
 *
 * Skills are stored in the `user_skills` table (Sequelize model). Admin-created
 * skills are marked with the creating admin's email and are meant to be shared
 * across the site.
 */
export async function registerAdminSkillRoutes(fastify: FastifyInstance) {
  // POST /api/admin/skills/get_skills - paginated skill list
  fastify.post('/skills/get_skills', async (request) => {
    const body = (request.body as any) || {};
    const keyword = (body.keyword || '').toString().trim();
    const offset = Math.max(0, Number(body.offset) || 0);
    const limit = Math.min(Math.max(1, Number(body.limit) || 100), 500);

    const where: any = {};
    if (keyword) {
      where[Op.or] = [
        { name: { [Op.like]: '%' + keyword + '%' } },
        { displayName: { [Op.like]: '%' + keyword + '%' } },
        { description: { [Op.like]: '%' + keyword + '%' } },
      ];
    }

    const { rows, count } = await UserSkill.findAndCountAll({
      where,
      order: [
        ['updatedAt', 'DESC'],
        ['createdAt', 'DESC'],
      ],
      limit,
      offset,
    });

    return { code: 0, data: { list: rows, total: count }, message: '' };
  });

  fastify.get('/skills/get_skills', async () => ({ code: 0, data: [], message: '' }));

  // POST /api/admin/skills/add_skill - create or update a skill (by id)
  fastify.post('/skills/add_skill', async (request) => {
    const body = (request.body as any) || {};
    const { id, name, type, displayName, description, instruction } = body;

    if (!name || !String(name).trim()) {
      return { code: 1, data: null, message: 'name is required' };
    }

    if (id) {
      const skill = await UserSkill.findByPk(id);
      if (!skill) {
        return { code: 1, data: null, message: 'Skill not found' };
      }
      await skill.update({ name, type, displayName, description, instruction });
      return { code: 0, data: skill, message: 'Updated' };
    }

    const skill = await UserSkill.create({
      name,
      type,
      displayName,
      description,
      instruction,
      email: request.userEmail || 'admin',
    });
    return { code: 0, data: skill, message: 'Created' };
  });

  fastify.get('/skills/add_skill', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/skills/remove_skill - delete a skill by id
  fastify.post('/skills/remove_skill', async (request) => {
    const body = (request.body as any) || {};
    const { id } = body;
    if (!id) {
      return { code: 1, data: null, message: 'id is required' };
    }
    await UserSkill.destroy({ where: { id } });
    return { code: 0, data: 1, message: 'Deleted' };
  });

  fastify.get('/skills/remove_skill', async () => ({ code: 0, data: 0, message: '' }));
}
