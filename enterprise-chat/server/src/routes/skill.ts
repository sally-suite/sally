import { FastifyInstance } from 'fastify';
import { Op } from 'sequelize';
import UserSkill from '../models/user_skills';
import SkillStore from '../models/skill_stores';
import SkillInstall from '../models/skill_installs';
import User from '../models/users';

/**
 * Skill Hub routes (mirrors agent.ts).
 *
 * Skills live in `user_skills`; the hub adds a review lifecycle
 * (`skill_stores`) and install relations (`skill_installs`). Installed skills
 * reference the same row, so owner updates propagate to all installers.
 *
 * Skills carry a `type` field for the document type they target
 * (doc/sheet/slide/...); `general` (or empty) means the skill applies to all
 * document types. Store listing/install filtering matches either the exact
 * type or the generic ones.
 */

const GENERIC_TYPES = ['general', ''];

/** Resolve the current user's id (users.id is a UUID). */
async function resolveUserId(request: any): Promise<string> {
  if (request.userId) return request.userId;
  const email = request.userEmail;
  if (!email) return '';
  const user = await User.findOne({ where: { email } });
  return user ? user.id : '';
}

/** A skill matches a docType when its type equals it or is generic. */
function matchesType(skillType: string | null | undefined, docType?: string): boolean {
  if (!docType) return true;
  const t = (skillType || 'general').toLowerCase();
  return t === docType.toLowerCase() || GENERIC_TYPES.includes(t);
}

export async function skillRoutes(fastify: FastifyInstance) {
  // POST /api/skill/publish_skill - submit one of my skills for review
  fastify.post('/publish_skill', async (request) => {
    const email = request.userEmail;
    const { id, categories = [], version } = request.body as any;
    if (!id) {
      return { code: 1, data: null, message: 'id is required' };
    }
    const skill: any = await UserSkill.findOne({ where: { id, email } });
    if (!skill) {
      return { code: 1, data: null, message: 'Skill not found or not owned by you' };
    }

    const [listing, created] = await SkillStore.findOrCreate({
      where: { skillId: id },
      defaults: {
        publisherEmail: email,
        status: 'pending',
        isOfficial: false,
        categories,
        version: version || '1.0',
      },
    });

    if (!created) {
      await listing.update({ status: 'pending', categories, version: version || '1.0' });
    }

    return {
      code: 0,
      data: listing,
      message: created ? 'Submitted for review' : 'Resubmitted for review',
    };
  });

  fastify.get('/publish_skill', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/skill/get_store_skills - browse approved listings
  fastify.post('/get_store_skills', async (request) => {
    const body = (request.body as any) || {};
    const keyword = (body.keyword || '').toString().trim();
    const { type: docType, category } = body;
    const limit = Math.min(Math.max(1, Number(body.limit) || 60), 200);
    const offset = Math.max(0, Number(body.offset) || 0);

    const listings = await SkillStore.findAll({ where: { status: 'approved' } });
    if (listings.length === 0) {
      return { code: 0, data: { list: [], total: 0 }, message: '' };
    }
    const skillIds = listings.map((l: any) => l.skillId);

    const where: any = { id: { [Op.in]: skillIds } };
    if (keyword) {
      where[Op.or] = [
        { name: { [Op.like]: '%' + keyword + '%' } },
        { displayName: { [Op.like]: '%' + keyword + '%' } },
        { description: { [Op.like]: '%' + keyword + '%' } },
      ];
    }
    const skills = await UserSkill.findAll({ where });
    const skillById = new Map<number, any>();
    for (const s of skills) {
      skillById.set((s as any).id, s);
    }

    const userId = await resolveUserId(request);
    const relations = userId
      ? await SkillInstall.findAll({ where: { userId, skillId: { [Op.in]: skillIds } } })
      : [];
    const relationBySkillId = new Map<number, any>();
    for (const r of relations) {
      relationBySkillId.set((r as any).skillId, r);
    }

    const list = listings
      .filter((l: any) => skillById.has(l.skillId))
      .filter((l: any) => {
        if (!category) return true;
        return (l.categories || []).includes(category);
      })
      .filter((l: any) => matchesType(skillById.get(l.skillId).type, docType))
      .map((l: any) => {
        const skill = skillById.get(l.skillId);
        return {
          ...skill.toJSON(),
          storeId: l.id,
          listingStatus: l.status,
          isOfficial: l.isOfficial,
          directShow: !!l.directShow,
          categories: l.categories || [],
          installCount: l.installCount || 0,
          publisherEmail: l.publisherEmail,
          isMine: skill.email === request.userEmail,
          installedByMe: relationBySkillId.get(skill.id)?.role === 'user',
        };
      });

    return {
      code: 0,
      data: { list: list.slice(offset, offset + limit), total: list.length },
      message: '',
    };
  });

  fastify.get('/get_store_skills', async () => ({ code: 0, data: { list: [], total: 0 }, message: '' }));

  // POST /api/skill/install_skill - install a published skill
  fastify.post('/install_skill', async (request) => {
    const { id } = request.body as any;
    if (!id) {
      return { code: 1, data: null, message: 'id is required' };
    }
    const userId = await resolveUserId(request);
    if (!userId) {
      return { code: 1, data: null, message: 'User not resolved' };
    }
    const listing: any = await SkillStore.findOne({ where: { skillId: id } });
    if (!listing || listing.status !== 'approved') {
      return { code: 1, data: null, message: 'Skill is not published' };
    }
    const skill: any = await UserSkill.findByPk(id);
    if (!skill) {
      return { code: 1, data: null, message: 'Skill not found' };
    }

    const [, created] = await SkillInstall.findOrCreate({
      where: { userId, skillId: id },
      defaults: { role: 'user' },
    });
    if (created) {
      await listing.increment('installCount');
    }
    return {
      code: 0,
      data: { ...skill.toJSON(), installedByMe: true, isMine: false },
      message: created ? 'Installed' : 'Already installed',
    };
  });

  fastify.get('/install_skill', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/skill/uninstall_skill - remove an installed skill (owners manage
  // their own skills through /api/user/*)
  fastify.post('/uninstall_skill', async (request) => {
    const { id } = request.body as any;
    if (!id) {
      return { code: 1, data: null, message: 'id is required' };
    }
    const userId = await resolveUserId(request);
    if (!userId) {
      return { code: 1, data: null, message: 'User not resolved' };
    }
    const relation: any = await SkillInstall.findOne({ where: { userId, skillId: id } });
    if (!relation) {
      return { code: 1, data: null, message: 'You have not installed this skill' };
    }
    if (relation.role === 'owner') {
      return { code: 1, data: null, message: 'Use remove_skill to delete your own skill' };
    }
    await relation.destroy();
    await SkillStore.increment('installCount', {
      by: -1,
      where: { skillId: id, installCount: { [Op.gt]: 0 } },
    });
    return { code: 0, data: 1, message: 'Uninstalled' };
  });

  fastify.get('/uninstall_skill', async () => ({ code: 0, data: '', message: '' }));
}
