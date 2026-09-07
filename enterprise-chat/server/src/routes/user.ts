import { FastifyInstance } from 'fastify';
import fs from 'fs/promises';
import path from 'path';
import { Op } from 'sequelize';
import UserSkill from '../models/user_skills';
import SkillInstall from '../models/skill_installs';
import SkillStore from '../models/skill_stores';
import User from '../models/users';
import { MEMORIES_DIR } from '../constants/paths';

/**
 * Collect the ids of skills that should be directly visible to every user
 * (skill_stores listings with status=approved AND directShow=true). Admins
 * control this per skill from the admin console; most skills still require a
 * Skill Hub install. Returns an empty array on any failure to stay resilient.
 */
async function getDirectShowSkillIds(): Promise<number[]> {
  try {
    const listings = await SkillStore.findAll({
      where: { status: 'approved', directShow: true },
      attributes: ['skillId'],
    });
    return (listings as any[]).map((l) => l.skillId);
  } catch (err) {
    console.error('Failed to load direct-show skills:', err);
    return [];
  }
}

interface MemoryInfo {
  name: string;
  content: string;
  createdAt?: string;
  updatedAt?: string;
}

async function readMemoryFromDir(memoryFilePath: string): Promise<MemoryInfo | null> {
  try {
    const stat = await fs.stat(memoryFilePath);
    const content = await fs.readFile(memoryFilePath, 'utf-8');
    const data = JSON.parse(content);
    if (!data.name || !data.content) return null;
    return {
      name: data.name,
      content: data.content,
      createdAt: data.createdAt || stat.birthtime.toISOString(),
      updatedAt: data.updatedAt || stat.mtime.toISOString(),
    };
  } catch {
    return null;
  }
}

export async function userRoutes(fastify: FastifyInstance) {
  // POST /api/user/check_state – return the currently authenticated user.
  fastify.post('/check_state', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: '', message: 'Unauthorized' });
    }
    return {
      code: 0,
      data: {
        type: 1,
        state: 'active',
        email,
        version: request.userVersion || 'basic',
        interval: 'day',
        points: -1, // no credit system in self-hosted build
        exp: Date.now() + 999999999999,
        activationType: 'local',
      },
    };
  });

  fastify.get('/check_state', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/user/get_monthly_quota – no quota system in the self-hosted build.
  fastify.post('/get_monthly_quota', async () => {
    return {
      code: 0,
      data: {
        progress: 0,
        remaining: 0,
        used: 0,
        quota: 0,
        exp: Date.now() + 999999999999,
      },
      message: '',
    };
  });

  fastify.get('/get_monthly_quota', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/user/add_memory
  fastify.post('/add_memory', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized: Missing email' });
    }
    const { name, content } = request.body as any;
    if (!name) return reply.code(400).send({ code: 400, data: null, message: 'Missing memory name' });
    if (!content) return reply.code(400).send({ code: 400, data: null, message: 'Missing memory content' });
    if (name.includes('/') || name.includes('\\') || name === '..' || name === '.') {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid memory name' });
    }

    await fs.mkdir(MEMORIES_DIR, { recursive: true });
    const memoryFilePath = path.join(MEMORIES_DIR, `${name}.json`);
    const now = new Date().toISOString();

    let existingMemory: any = null;
    try {
      const existingContent = await fs.readFile(memoryFilePath, 'utf-8');
      existingMemory = JSON.parse(existingContent);
    } catch { /* ignore */ }

    const memory = {
      name,
      content,
      createdAt: existingMemory?.createdAt || now,
      updatedAt: now,
    };
    await fs.writeFile(memoryFilePath, JSON.stringify(memory, null, 2), 'utf-8');
    return { code: 0, data: memory, message: existingMemory ? 'Memory updated successfully' : 'Memory created successfully' };
  });

  fastify.get('/add_memory', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/user/get_memories
  fastify.post('/get_memories', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    const { name } = request.body as any;
    if (name) {
      if (name.includes('/') || name.includes('\\') || name === '..' || name === '.') {
        return reply.code(400).send({ code: 400, data: null, message: 'Invalid memory name' });
      }
      const memoryFilePath = path.join(MEMORIES_DIR, `${name}.json`);
      const memory = await readMemoryFromDir(memoryFilePath);
      if (!memory) return { code: 0, data: { name, content: '' }, message: 'Memory not found' };
      return { code: 0, data: memory, message: '' };
    }

    let memoryFiles: string[];
    try { memoryFiles = await fs.readdir(MEMORIES_DIR); } catch { return { code: 0, data: [], message: '' }; }

    const memories: MemoryInfo[] = [];
    for (const fileName of memoryFiles) {
      if (!fileName.endsWith('.json')) continue;
      const memoryFilePath = path.join(MEMORIES_DIR, fileName);
      const memory = await readMemoryFromDir(memoryFilePath);
      if (!memory) continue;
      memories.push(memory);
    }
    memories.sort((a, b) => {
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return dateB - dateA;
    });
    return { code: 0, data: memories, message: '' };
  });

  fastify.get('/get_memories', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/user/remove_memory
  fastify.post('/remove_memory', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { name } = request.body as any;
    if (!name) return reply.code(400).send({ code: 400, data: null, message: 'Missing memory name' });
    if (name.includes('/') || name.includes('\\') || name === '..' || name === '.') {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid memory name' });
    }
    const memoryFilePath = path.join(MEMORIES_DIR, `${name}.json`);
    try { await fs.unlink(memoryFilePath); } catch (err: any) {
      if (err.code === 'ENOENT') return { code: 404, data: 0, message: 'Memory not found' };
      throw err;
    }
    return { code: 0, data: 1, message: 'delete success' };
  });

  fastify.get('/remove_memory', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/user/add_skill
  fastify.post('/add_skill', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { name, type, displayName, description, instruction } = request.body as any;
    if (!name) return reply.code(400).send({ code: 400, data: null, message: 'Missing skill name' });

    const existingSkill = await UserSkill.findOne({ where: { email, name } });
    if (existingSkill) {
      await existingSkill.update({ type, displayName, description, instruction });
      return { code: 0, data: existingSkill, message: 'Skill updated successfully' };
    }
    const skill = await UserSkill.create({ name, type, displayName, description, instruction, email });
    return { code: 0, data: skill, message: 'Skill created successfully' };
  });

  fastify.get('/add_skill', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/user/get_skills
  fastify.post('/get_skills', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    // Visible skills: the current user's own skills, skills installed from the
    // Skill Hub, plus admin-marked "direct show" skills (no install needed).
    const ownSkillIds = (await UserSkill.findAll({
      where: { email },
      attributes: ['id'],
    })).map((s: any) => s.id);

    const installedIds: number[] = [];
    const directShowIds = await getDirectShowSkillIds();
    try {
      const { userId } = request as any;
      let uid = userId;
      if (!uid && email) {
        const user = await User.findOne({ where: { email }, attributes: ['id'] });
        uid = (user as any)?.id;
      }
      if (uid) {
        const installs = await SkillInstall.findAll({ where: { userId: uid, role: 'user' } });
        for (const rel of installs as any[]) {
          installedIds.push(rel.skillId);
        }
      }
    } catch (err) {
      console.error('Failed to load installed skills:', err);
    }

    const visibleIds = Array.from(new Set([...ownSkillIds, ...installedIds, ...directShowIds]));
    if (visibleIds.length === 0) {
      return { code: 0, data: [], message: '' };
    }

    const skills = await UserSkill.findAll({
      where: { id: { [Op.in]: visibleIds } },
      order: [['createdAt', 'DESC']],
    });

    return { code: 0, data: skills, message: '' };
  });

  fastify.get('/get_skills', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/user/remove_skill
  fastify.post('/remove_skill', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { name } = request.body as any;
    if (!name) return reply.code(400).send({ code: 400, data: null, message: 'Missing skill name' });
    if (name.includes('/') || name.includes('\\') || name === '..' || name === '.') {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid skill name' });
    }
    // Only allow removing a skill that belongs to the current user (admin
    // shared skills are managed through the /api/admin/skills/* routes).
    const deleted = await UserSkill.destroy({ where: { name, email } });
    if (deleted === 0) return { code: 404, data: 0, message: 'Skill not found' };
    return { code: 0, data: 1, message: 'delete success' };
  });

  fastify.get('/remove_skill', async () => ({ code: 0, data: '', message: '' }));
}
