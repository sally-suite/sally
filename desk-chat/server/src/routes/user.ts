import { FastifyInstance } from 'fastify';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import matter from 'gray-matter';
import UserSkill from '../models/user_skills';
import { iniDatabase } from '../service/database';
import { getAccessKey } from '../service/access';
import { verifyLicense, getLicenseVersion } from '../utils/license';
import { SYSTEM_ACTIVATION_KEY } from '../plugins/auth';
import { localDeskRecordEmail } from '../utils/local-data-scope';
import { hasToken, getToken, proxyToSally, saveUserState, getCachedUserState, isUserStateExpired, clearToken } from '../service/online-auth';

const MEMORIES_DIR = path.join(os.homedir(), '.Sally', 'memories');
const SKILLS_DIR = path.join(os.homedir(), '.Sally', 'skills');

interface MemoryInfo {
  name: string;
  content: string;
  title?: string;
  tags?: string[];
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
      title: data.title || (data.content ? data.content.slice(0, 30) : data.name),
      tags: data.tags || undefined,
      createdAt: data.createdAt || stat.birthtime.toISOString(),
      updatedAt: data.updatedAt || stat.mtime.toISOString(),
    };
  } catch {
    return null;
  }
}

let licenseCache: { data: any; expiresAt: number } | null = null;

/** Drop the cached offline-license state (call when the license is cleared). */
export function invalidateUserLicenseCache() {
  licenseCache = null;
}

export async function userRoutes(fastify: FastifyInstance) {
  // POST /api/user/check_state
  fastify.post('/check_state', async (request, reply) => {
    // First, check if online token exists
    const online = await hasToken();
    if (online) {
      try {
        const cachedState = await getCachedUserState();
        const headers: Record<string, string> = {};
        if (cachedState?.email) {
          headers['email'] = cachedState.email;
        }
        const result = await proxyToSally('/api/user/check_state', { headers });
        if (result.code === 0 && result.data && !isUserStateExpired(result.data)) {
          // Add activationType marker
          const data = { ...result.data, activationType: 'online' };
          await saveUserState(data);
          return { code: 0, data };
        }
        // Online server rejected the key or reported it expired → clear local
        // credentials so the user is forced to re-activate.
        await clearToken();
      } catch {
        // Online check failed (network or auth error). If the locally cached
        // state is already past its expiry, treat the license as expired and
        // clear local credentials instead of serving stale "paid" state.
        const cachedState = await getCachedUserState();
        if (isUserStateExpired(cachedState)) {
          await clearToken();
        } else {
          // Fall through to cached / offline check if online fails
        }
      }
    }

    // Check cached user state as fallback (never serve an expired state)
    const cachedState = await getCachedUserState();
    if (cachedState && !isUserStateExpired(cachedState)) {
      return { code: 0, data: cachedState, cached: true };
    }
    if (cachedState && isUserStateExpired(cachedState)) {
      await clearToken();
    }

    // Fallback to offline RSA verification
    if (licenseCache && Date.now() < licenseCache.expiresAt) {
      return { code: 0, data: licenseCache.data, cached: true };
    }

    await iniDatabase();
    const token = await getAccessKey(SYSTEM_ACTIVATION_KEY);
    // Enterprise-session desktop: no stored Sally license key, but the global
    // auth hook already authenticated the user (license or server-side
    // enterprise session). Report that identity so the frontend user context
    // has a real email for history scoping instead of hard-failing with 401.
    const sessionEmail = (request as any).userEmail || '';
    if (!token) {
      if (sessionEmail) {
        // Local free-use mode (no Sally license, no enterprise session): serve a
        // minimal default state so the frontend unlocks. No key, no valid exp
        // and no points — otherwise the client's hasValidLicense / quota UI
        // would treat it as an activated Sally license.
        if ((request as any).userVersion === 'local') {
          return {
            code: 0,
            data: {
              type: 1,
              state: 'paid',
              email: sessionEmail,
              version: '',
              interval: 'day',
              activationType: 'local',
            },
          };
        }
        // Enterprise-session desktop: no stored Sally license key, but the
        // global auth hook already authenticated the user via the server-side
        // enterprise session.
        return {
          code: 0,
          data: {
            type: 1,
            state: 'paid',
            email: sessionEmail,
            version: '',
            interval: 'day',
            points: 999999,
            exp: Date.now() + 999999999,
            activationType: 'session',
          },
        };
      }
      return reply.code(401).send({ code: 401, data: '', message: 'access key error' });
    }

    const result = await verifyLicense(token);
    if (result.valid) {
      const offlineData = {
        type: 1,
        state: 'paid',
        email: result.data.user,
        version: getLicenseVersion(result.data),
        interval: 'day',
        points: 999999,
        // Use the real license expiry (ms). Never fake `exp` — the client
        // treats an `exp` in the past as an expired license.
        exp: result.expiry,
        key: token,
        activationType: 'offline',
      };
      licenseCache = {
        data: offlineData,
        expiresAt: result.expiry || (Date.now() + 24 * 60 * 60 * 1000 * 30),
      };
      return { code: 0, data: offlineData };
    }
    return reply.code(401).send({ code: 401, message: result.reason });
  });

  fastify.get('/check_state', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/user/get_monthly_quota – proxy to sally.bot if online activated
  fastify.post('/get_monthly_quota', async (request, reply) => {
    const online = await hasToken();
    if (!online) {
      // Offline users have no monthly quota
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
    }

    try {
      const result = await proxyToSally('/api/user/get_monthly_quota');
      if (result.code === 0 && result.data) {
        return { code: 0, data: result.data, message: '' };
      }
      return { code: 0, data: null, message: result.message || 'Failed to get quota' };
    } catch {
      return { code: 0, data: null, message: 'Failed to connect to online service' };
    }
  });

  fastify.get('/get_monthly_quota', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/user/add_memory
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
      title: title !== undefined ? title : existingMemory?.title || content.slice(0, 30),
      tags: tags !== undefined ? tags : existingMemory?.tags,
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

    const existingSkill = await UserSkill.findOne({ where: { name } });
    if (existingSkill) {
      await existingSkill.update({ type, displayName, description, instruction });
      return { code: 0, data: existingSkill, message: 'Skill updated successfully' };
    }
    const skill = await UserSkill.create({
      name, type, displayName, description, instruction, email: localDeskRecordEmail(),
    });
    return { code: 0, data: skill, message: 'Skill created successfully' };
  });

  fastify.get('/add_skill', async () => ({ code: 0, data: '', message: '' }));

  // List chat-type skills installed in ~/.Sally/skills (one SKILL.md per
  // directory). Same shape as the enterprise shared skills directory.
  const listDirSkills = async () => {
    let skillDirs: string[];
    try { skillDirs = await fs.readdir(SKILLS_DIR); } catch { return []; }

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
  };

  // POST /api/user/get_skills
  // Mirrors the enterprise split: type === 'chat' skills live in the
  // ~/.Sally/skills directory on disk (read by the local agent's prompt
  // injection and the skills page); other types (doc/sheet/slide sidebar
  // skills) live in the local database.
  fastify.post('/get_skills', async (request, reply) => {
    const email = request.userEmail;
    if (!email) return reply.code(401).send({ code: 401, data: null, message: 'Unauthorized' });

    const { type } = (request.body || {}) as { type?: string };
    if (type === 'chat') {
      return { code: 0, data: await listDirSkills(), message: '' };
    }

    const skills = await UserSkill.findAll({
      where: { email },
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
    const skillDirPath = path.join(SKILLS_DIR, name);
    try { await fs.rm(skillDirPath, { recursive: true, force: false }); } catch (err: any) {
      if (err.code === 'ENOENT') return { code: 404, data: 0, message: 'Skill not found' };
      throw err;
    }
    return { code: 0, data: 1, message: 'delete success' };
  });

  fastify.get('/remove_skill', async () => ({ code: 0, data: '', message: '' }));
}
