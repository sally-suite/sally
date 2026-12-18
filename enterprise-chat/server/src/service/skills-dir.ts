/**
 * Local skills directory access: scan ~/.Sally/skills/<name>/SKILL.md
 * (gray-matter frontmatter) and delete skills. Same conventions and data
 * shape as routes/user.ts /get_skills /remove_skill — no per-email isolation
 * (desktop, single user per machine).
 * @module service/skills-dir
 */

import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { SKILLS_DIR } from '../constants/paths';

export { SKILLS_DIR };

/**
 * Project-level skills live inside the project directory so they travel with
 * the project and are shared by its members: `<project root>/skills`.
 */
export const PROJECT_SKILLS_DIR_NAME = 'skills';

export interface DirSkill {
  name: string;
  description: string;
  type?: string;
  displayName: string;
  instruction?: string;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Scan the skills dir for `<name>/SKILL.md` and parse each with gray-matter.
 * Mirrors routes/user.ts /get_skills. Never throws: a missing dir yields [].
 * `dir` defaults to the global store; pass the project skills directory to
 * scan project-level skills with the same format.
 */
export async function listDirSkills(dir: string = SKILLS_DIR): Promise<DirSkill[]> {
  let skillDirs: string[];
  try {
    skillDirs = await fs.readdir(dir);
  } catch {
    return [];
  }

  const skills: DirSkill[] = [];
  for (const dirName of skillDirs) {
    const skillDirPath = path.join(dir, dirName);
    try {
      const stat = await fs.stat(skillDirPath);
      if (!stat.isDirectory()) continue;
      const content = await fs.readFile(path.join(skillDirPath, 'SKILL.md'), 'utf-8');
      const { data, content: instruction } = matter(content);
      if (!data.name || !data.description) continue;
      skills.push({
        name: dirName,
        description: data.description,
        type: data.type,
        displayName: data.displayName || data.name,
        instruction: instruction.trim() || undefined,
        createdAt: stat.birthtime.toISOString(),
        updatedAt: stat.mtime.toISOString(),
      });
    } catch {
      continue;
    }
  }

  skills.sort((a, b) => {
    const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return dateB - dateA;
  });
  return skills;
}

/** Find one installed skill (with its instruction) by dir name. */
export async function findDirSkill(name: string): Promise<DirSkill | null> {
  const skills = await listDirSkills();
  return skills.find((s) => s.name === name) ?? null;
}

/** Validate a skill name against path traversal (same rules as /remove_skill). */
export function isValidSkillName(name: string): boolean {
  return Boolean(name) && !name.includes('/') && !name.includes('\\') && name !== '..' && name !== '.';
}

/** Delete an installed skill directory. Returns false when it does not exist. */
export async function deleteDirSkill(name: string): Promise<boolean> {
  if (!isValidSkillName(name)) {
    throw new Error('Invalid skill name');
  }
  const skillDirPath = path.join(SKILLS_DIR, name);
  try {
    await fs.rm(skillDirPath, { recursive: true, force: false });
    return true;
  } catch (err: any) {
    if (err?.code === 'ENOENT') return false;
    throw err;
  }
}

/** Ensure the skills dir exists (used before installs). */
export function ensureSkillsDir(): void {
  fsSync.mkdirSync(SKILLS_DIR, { recursive: true });
}
