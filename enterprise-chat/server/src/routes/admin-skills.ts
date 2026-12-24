import { FastifyInstance } from 'fastify';
import { Op } from 'sequelize';
import UserSkill from '../models/user_skills';
import SkillStore from '../models/skill_stores';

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

  // ── Skill Hub review (mirrors admin-agents.ts) ──────────────
  // POST /api/admin/skills/store/get_skills - listing list w/ skill info
  fastify.post('/skills/store/get_skills', async (request) => {
    const body = (request.body as any) || {};
    const { status, keyword } = body;
    const offset = Math.max(0, Number(body.offset) || 0);
    const limit = Math.min(Math.max(1, Number(body.limit) || 100), 500);

    const where: any = {};
    if (status) where.status = status;

    const listings = await SkillStore.findAll({
      where,
      order: [['updatedAt', 'DESC']],
    });
    const skillIds = listings.map((l: any) => l.skillId);

    const skillWhere: any = skillIds.length > 0 ? { id: { [Op.in]: skillIds } } : { id: -1 };
    if (keyword) {
      skillWhere[Op.or] = [
        { name: { [Op.like]: '%' + keyword + '%' } },
        { displayName: { [Op.like]: '%' + keyword + '%' } },
        { description: { [Op.like]: '%' + keyword + '%' } },
      ];
    }
    const skills = await UserSkill.findAll({ where: skillWhere });
    const skillById = new Map<number, any>();
    for (const s of skills) {
      skillById.set((s as any).id, s);
    }

    const list = listings
      .filter((l: any) => skillById.has(l.skillId))
      .map((l: any) => ({
        ...l.toJSON(),
        skill: skillById.get(l.skillId).toJSON(),
      }));

    return { code: 0, data: { list: list.slice(offset, offset + limit), total: list.length }, message: '' };
  });

  fastify.get('/skills/store/get_skills', async () => ({ code: 0, data: { list: 0, total: 0 }, message: '' }));

  // POST /api/admin/skills/store/publish - admin publishes a skill directly
  // (approved + official, skipping the pending review flow). directShow=true
  // additionally makes the skill appear in every user's list without install.
  fastify.post('/skills/store/publish', async (request) => {
    const { id, directShow = false } = (request.body as any) || {};
    if (!id) return { code: 1, data: null, message: 'id is required' };
    const skill: any = await UserSkill.findByPk(id);
    if (!skill) return { code: 1, data: null, message: 'Skill not found' };

    const [listing, created] = await SkillStore.findOrCreate({
      where: { skillId: id },
      defaults: {
        publisherEmail: request.userEmail || 'admin',
        status: 'approved',
        isOfficial: true,
        directShow: !!directShow,
        reviewedBy: request.userEmail || 'admin',
        reviewedAt: new Date(),
      },
    });
    if (!created && (listing.status !== 'approved' || listing.directShow !== !!directShow)) {
      await listing.update({
        status: 'approved',
        isOfficial: true,
        directShow: !!directShow,
        reviewedBy: request.userEmail || 'admin',
        reviewedAt: new Date(),
      });
    }
    return { code: 0, data: listing, message: created ? 'Published' : 'Updated' };
  });

  fastify.get('/skills/store/publish', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/skills/store/set_direct_show - toggle "show in every
  // user's skill list without install" for an approved listing.
  fastify.post('/skills/store/set_direct_show', async (request) => {
    const { id, directShow } = (request.body as any) || {};
    if (!id) return { code: 1, data: null, message: 'id is required' };
    const listing: any = await SkillStore.findOne({ where: { skillId: id } });
    if (!listing) return { code: 1, data: null, message: 'Listing not found' };
    if (listing.status !== 'approved') {
      return { code: 1, data: null, message: 'Only approved listings can be direct-shown' };
    }
    await listing.update({ directShow: !!directShow });
    return { code: 0, data: listing, message: directShow ? 'Direct show enabled' : 'Direct show disabled' };
  });

  fastify.get('/skills/store/set_direct_show', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/skills/store/approve
  fastify.post('/skills/store/approve', async (request) => {
    const { id, reviewComment } = (request.body as any) || {};
    if (!id) return { code: 1, data: null, message: 'id is required' };
    const listing: any = await SkillStore.findOne({ where: { skillId: id } });
    if (!listing) return { code: 1, data: null, message: 'Listing not found' };
    await listing.update({
      status: 'approved',
      reviewComment: reviewComment || null,
      reviewedBy: request.userEmail || 'admin',
      reviewedAt: new Date(),
    });
    return { code: 0, data: listing, message: 'Approved' };
  });

  fastify.get('/skills/store/approve', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/skills/store/reject
  fastify.post('/skills/store/reject', async (request) => {
    const { id, reviewComment } = (request.body as any) || {};
    if (!id) return { code: 1, data: null, message: 'id is required' };
    const listing: any = await SkillStore.findOne({ where: { skillId: id } });
    if (!listing) return { code: 1, data: null, message: 'Listing not found' };
    await listing.update({
      status: 'rejected',
      reviewComment: reviewComment || null,
      reviewedBy: request.userEmail || 'admin',
      reviewedAt: new Date(),
    });
    return { code: 0, data: listing, message: 'Rejected' };
  });

  fastify.get('/skills/store/reject', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/skills/store/unpublish - take a published skill off the hub
  fastify.post('/skills/store/unpublish', async (request) => {
    const { id } = (request.body as any) || {};
    if (!id) return { code: 1, data: null, message: 'id is required' };
    const listing: any = await SkillStore.findOne({ where: { skillId: id } });
    if (!listing) return { code: 1, data: null, message: 'Listing not found' };
    await listing.update({
      status: 'deprecated',
      reviewedBy: request.userEmail || 'admin',
      reviewedAt: new Date(),
    });
    return { code: 0, data: listing, message: 'Unpublished' };
  });

  fastify.get('/skills/store/unpublish', async () => ({ code: 0, data: null, message: '' }));

  // POST /api/admin/skills/store/remove_listing - drop a listing entirely
  fastify.post('/skills/store/remove_listing', async (request) => {
    const { id } = (request.body as any) || {};
    if (!id) return { code: 1, data: null, message: 'id is required' };
    await SkillStore.destroy({ where: { skillId: id } });
    return { code: 0, data: 1, message: 'Removed' };
  });

  fastify.get('/skills/store/remove_listing', async () => ({ code: 0, data: 0, message: '' }));
}
