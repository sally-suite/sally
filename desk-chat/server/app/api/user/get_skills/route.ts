import { NextResponse } from "next/server";
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import matter from 'gray-matter';

const SKILLS_DIR = path.join(os.homedir(), '.Sally', 'skills');

interface SkillInfo {
  name: string;
  description: string;
  type?: string;
  displayName?: string;
  instruction?: string;
  hasScripts: boolean;
  hasReferences: boolean;
  hasAssets: boolean;
  createdAt?: string;
  updatedAt?: string;
}

async function readSkillFromDir(skillDirPath: string): Promise<SkillInfo | null> {
  const skillMdPath = path.join(skillDirPath, 'SKILL.md');

  let stat: { birthtime: string; mtime: string };
  try {
    const rawStat = await fs.stat(skillMdPath);
    stat = { birthtime: rawStat.birthtime.toISOString(), mtime: rawStat.mtime.toISOString() };
  } catch {
    return null;
  }

  let content: string;
  try {
    content = await fs.readFile(skillMdPath, 'utf-8');
  } catch {
    return null;
  }

  const { data, content: instruction } = matter(content);

  if (!data.name || !data.description) {
    return null;
  }

  const name = path.basename(skillDirPath);

  let hasScripts = false;
  let hasReferences = false;
  let hasAssets = false;
  try {
    const entries = await fs.readdir(skillDirPath, { withFileTypes: true });
    hasScripts = entries.some(e => e.isDirectory() && e.name === 'scripts');
    hasReferences = entries.some(e => e.isDirectory() && e.name === 'references');
    hasAssets = entries.some(e => e.isDirectory() && e.name === 'assets');
  } catch { /* ignore */ }

  return {
    name,
    description: data.description,
    type: data.type,
    displayName: data.displayName || data.name,
    instruction: instruction.trim() || undefined,
    hasScripts,
    hasReferences,
    hasAssets,
    createdAt: stat.birthtime,
    updatedAt: stat.mtime,
  };
}

export async function POST(req: Request) {
  const email: string = req.headers.get('user-email') || req.headers.get('email') || 'empty';

  if (!email) {
    return NextResponse.json({ code: 401, data: null, message: "Unauthorized" }, { status: 401 });
  }

  try {
    let body: any = {};
    try {
      body = await req.json();
    } catch (e) {
      return NextResponse.json({ code: 400, data: null, message: "Invalid request body" }, { status: 400 });
    }
    const { type } = body;

    let skillDirs: string[];
    try {
      skillDirs = await fs.readdir(SKILLS_DIR);
    } catch {
      return NextResponse.json({ code: 0, data: [], message: "" });
    }

    const skills: SkillInfo[] = [];
    for (const dirName of skillDirs) {
      const skillDirPath = path.join(SKILLS_DIR, dirName);
      let isDir: boolean;
      try {
        isDir = (await fs.stat(skillDirPath)).isDirectory();
      } catch {
        continue;
      }
      if (!isDir) continue;

      const skill = await readSkillFromDir(skillDirPath);
      if (!skill) continue;

      skills.push(skill);
    }

    skills.sort((a, b) => {
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return dateB - dateA;
    });

    return NextResponse.json({ code: 0, data: skills, message: "" });
  } catch (error: any) {
    return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to fetch skills" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return NextResponse.json({ code: 0, data: "", message: "" });
}

