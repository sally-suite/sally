import { FastifyInstance } from 'fastify';
import fs from 'fs/promises';
import path from 'path';
import { Op } from 'sequelize';
import matter from 'gray-matter';
import UserSkill from '../models/user_skills';
import SkillInstall from '../models/skill_installs';
import SkillStore from '../models/skill_stores';
import User from '../models/users';
import { MEMORIES_DIR, SKILLS_DIR } from '../constants/paths';
import UserMemory from '../models/user_memories';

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
  title?: string;
  tags?: string[];
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Serialize a DB memory row into the API shape. `title` falls back to a
 * content excerpt so legacy clients/records without a title still render
 * a readable label.
 */
function serializeMemory(row: any): MemoryInfo {
  return {
    name: row.name,
    content: row.content,
    title: row.title || (row.content ? row.content.slice(0, 30) : row.name),
    tags: row.tags || undefined,
    createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : undefined,
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : undefined,
  };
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

/**
 * List skills installed in the shared skills directory (SKILLS_DIR/<slug>/,
 * each with a SKILL.md frontmatter). Mirrors the desktop implementation so
 * Skill Hub–installed skills are visible to agents with type=chat.
 */
async function listDirSkills(): Promise<any[]> {
  let skillDirs: string[];
  try {
    skillDirs = await fs.readdir(SKILLS_DIR);
  } catch {
    return [];
  }

  const skills: any[] = [];
  for (const dirName of skillDirs) {
    const skillDirPath = path.join(SKILLS_DIR, dirName);
    let isDir: boolean;
    try { isDir = (await fs.stat(skillDirPath)).isDirectory(); } catch { continue; }
    if (!isDir) continue;

    const skillMdPath = path.join(skillDirPath, 'SKILL.md');
    let stat: any;
    try { stat = await fs.stat(skillMdPath); } catch { continue; }
    let content: string;
    try { content = await fs.readFile(skillMdPath, 'utf-8'); } catch { continue; }

    const { data, content: instruction } = matter(content);
    if (!data.name || !data.description) continue;

    let hasScripts = false, hasReferences = false, hasAssets = false;
    try {
      const entries = await fs.readdir(skillDirPath, { withFileTypes: true });
      hasScripts = entries.some((e: any) => e.isDirectory() && e.name === 'scripts');
      hasReferences = entries.some((e: any) => e.isDirectory() && e.name === 'references');
      hasAssets = entries.some((e: any) => e.isDirectory() && e.name === 'assets');
    } catch { /* ignore */ }

    skills.push({
      name: dirName,
      description: data.description,
      type: data.type,
      displayName: data.displayName || data.name,
      instruction: instruction.trim() || undefined,
      hasScripts, hasReferences, hasAssets,
      createdAt: stat.birthtime.toISOString(),
      updatedAt: stat.mtime.toISOString(),
    });
  }

  skills.sort((a, b) => {
    const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return dateB - dateA;
  });
  return skills;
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

  // POST /api/user/add_memory – upsert a memory note into the database.
  // Accepts { name, content, title?, tags? }; `name` stays the external key
  // so old clients keep working. Legacy records that live in MEMORIES_DIR
  // files are left untouched (read via get_memories fallback).
  fastify.post('/add_memory', async (request, reply) => {
    const email = request.userEmail;
    if (!email) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized: Missing email' });
    }
    const { name, content, title, tags } = request.body as any;
    if (!name) return reply.code(400).send({ code: 400, data: null, message: 'Missing memory name' });
    if (!content) return reply.code(400).send({ code: 400, data: null, message: 'Missing memory content' });
    if (name.includes('/') || name.includes('\\') || name === '..' || name === '.') {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid memory name' });
    }

    const existingMemory = await UserMemory.findOne({ where: { email, name } });
    let memory: any;
    if (existingMemory) {
      await existingMemory.update({
        content,
        title: title !== undefined ? title : existingMemory.title,
        tags: tags !== undefined ? tags : existingMemory.tags,
      });
      memory = existingMemory;
    } else {
      memory = await UserMemory.create({
        name,
        content,
        title: title !== undefined ? title : content.slice(0, 30),
        tags: tags || null,
        email,
      });
    }
    return {
      code: 0,
      data: serializeMemory(memory),
      message: existingMemory ? 'Memory updated successfully' : 'Memory created successfully',
    };
  });

  fastify.get('/add_memory', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/user/get_memories – read memory notes from the database.
  // For backward compatibility, records that still live in legacy
  // MEMORIES_DIR files (not yet in the DB) are returned as read-only
  // entries merged into the list.
  fastify.post('/get_memories', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    const { name } = request.body as any;
    if (name) {
      if (name.includes('/') || name.includes('\\') || name === '..' || name === '.') {
        return reply.code(400).send({ code: 400, data: null, message: 'Invalid memory name' });
      }
      const row = await UserMemory.findOne({ where: { email, name } });
      if (row) return { code: 0, data: serializeMemory(row), message: '' };
      // Fallback: legacy file-based record
      const legacy = await readMemoryFromDir(path.join(MEMORIES_DIR, `${name}.json`));
      if (!legacy) return { code: 0, data: { name, content: '' }, message: 'Memory not found' };
      return {
        code: 0,
        data: { ...legacy, title: legacy.title || (legacy.content ? legacy.content.slice(0, 30) : legacy.name) },
        message: '',
      };
    }

    const rows = await UserMemory.findAll({
      where: { email },
      order: [['createdAt', 'DESC']],
    });
    const memories: MemoryInfo[] = rows.map((r: any) => serializeMemory(r));
    const dbNames = new Set(memories.map((m) => m.name));

    // Merge legacy file-based memories that have not been written to DB yet
    let memoryFiles: string[] = [];
    try { memoryFiles = await fs.readdir(MEMORIES_DIR); } catch { /* dir missing */ }
    for (const fileName of memoryFiles) {
      if (!fileName.endsWith('.json')) continue;
      const legacy = await readMemoryFromDir(path.join(MEMORIES_DIR, fileName));
      if (!legacy || dbNames.has(legacy.name)) continue;
      memories.push({
        ...legacy,
        title: legacy.title || (legacy.content ? legacy.content.slice(0, 30) : legacy.name),
      });
    }
    memories.sort((a, b) => {
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return dateB - dateA;
    });
    return { code: 0, data: memories, message: '' };
  });

  fastify.get('/get_memories', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/user/remove_memory – delete from DB; falls back to the legacy
  // MEMORIES_DIR file when the record was never migrated to the DB.
  fastify.post('/remove_memory', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    const { name } = request.body as any;
    if (!name) return reply.code(400).send({ code: 400, data: null, message: 'Missing memory name' });
    if (name.includes('/') || name.includes('\\') || name === '..' || name === '.') {
      return reply.code(400).send({ code: 400, data: null, message: 'Invalid memory name' });
    }
    const deleted = await UserMemory.destroy({ where: { email, name } });
    if (deleted > 0) return { code: 0, data: deleted, message: 'delete success' };
    // Fallback: delete legacy file-based record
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
  // - type === 'chat': skills live in the shared skills directory on disk
  //   (installed via Skill Hub) — list the directory, same shape as desktop.
  // - other types (doc/sheet/slide/email/...): skills live in the database
  //   (user-owned + Skill Hub installs + admin "direct show").
  fastify.post('/get_skills', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    const { type } = (request.body || {}) as { type?: string };
    if (type === 'chat') {
      return { code: 0, data: await listDirSkills(), message: '' };
    }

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

  // GET /api/user/search?q=&limit= — registered users for invite pickers (enterprise).
  fastify.get('/search', async (request, reply) => {
    const self = request.userEmail;
    if (!self) {
      return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });
    }
    const { q: rawQ, limit: rawLimit } = request.query as { q?: string; limit?: string };
    const q = (rawQ || '').trim();
    if (!q) {
      return { code: 0, data: { users: [] }, message: 'ok' };
    }
    const limit = Math.min(20, Math.max(1, Number(rawLimit) || 10));
    const selfNorm = self.trim().toLowerCase();
    const escaped = q.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
    const pattern = `%${escaped}%`;
    const rows = await User.findAll({
      where: {
        enabled: true,
        [Op.or]: [
          { email: { [Op.iLike]: pattern } },
          { name: { [Op.iLike]: pattern } },
        ],
      },
      attributes: ['email', 'name'],
      limit: limit + 1,
      order: [['email', 'ASC']],
    });
    const users = rows
      .map((u) => ({
        email: String(u.email || '').trim().toLowerCase(),
        name: String(u.name || '').trim() || null,
      }))
      .filter((u) => u.email && u.email !== selfNorm)
      .slice(0, limit);
    return { code: 0, data: { users }, message: 'ok' };
  });
  fastify.post('/search', async () => ({ code: 0, data: { users: [] }, message: 'ok' }));
}
