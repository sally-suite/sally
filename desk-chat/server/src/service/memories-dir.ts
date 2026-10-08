/**
 * Memory notes stored as JSON files in ~/.Sally/memories/<name>.json.
 * Same file shape and conventions as routes/user.ts /add_memory /get_memory
 * (name, content, title, tags, createdAt, updatedAt) — no per-email isolation
 * (desktop, single user per machine). The server-side siege `memory` command
 * and the agent-loop system-prompt summary both read this store.
 * @module service/memories-dir
 */

import fs from 'fs/promises';
import path from 'path';
import os from 'os';

export const MEMORIES_DIR = path.join(os.homedir(), '.Sally', 'memories');

export interface MemoryNote {
  name: string;
  content: string;
  title?: string;
  tags?: string[];
  createdAt?: string;
  updatedAt?: string;
}

/** Special profile note excluded from dynamic listings. */
export const PROFILE_KEY = 'user_personal_profile';

/** Read one memory file; null when missing/corrupt (same as routes/user.ts). */
export async function readMemoryNote(name: string): Promise<MemoryNote | null> {
  if (!isValidMemoryName(name)) return null;
  try {
    const filePath = path.join(MEMORIES_DIR, `${name}.json`);
    const stat = await fs.stat(filePath);
    const data = JSON.parse(await fs.readFile(filePath, 'utf-8'));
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

/** List all memory notes (missing dir → []). */
export async function listMemoryNotes(): Promise<MemoryNote[]> {
  let files: string[];
  try {
    files = await fs.readdir(MEMORIES_DIR);
  } catch {
    return [];
  }
  const notes: MemoryNote[] = [];
  for (const fileName of files) {
    if (!fileName.endsWith('.json')) continue;
    const note = await readMemoryNote(fileName.replace(/\.json$/, ''));
    if (note) notes.push(note);
  }
  return notes;
}

/** Create or update a memory note (upsert by name). */
export async function writeMemoryNote(note: MemoryNote): Promise<MemoryNote> {
  if (!isValidMemoryName(note.name)) {
    throw new Error('Invalid memory name');
  }
  await fs.mkdir(MEMORIES_DIR, { recursive: true });
  const filePath = path.join(MEMORIES_DIR, `${note.name}.json`);
  let createdAt = note.createdAt;
  if (!createdAt) {
    try {
      const existing = JSON.parse(await fs.readFile(filePath, 'utf-8'));
      createdAt = existing.createdAt;
    } catch {
      createdAt = new Date().toISOString();
    }
  }
  const memory: MemoryNote = {
    name: note.name,
    content: note.content,
    title: note.title || note.content.slice(0, 30),
    ...(note.tags && note.tags.length > 0 ? { tags: note.tags } : {}),
    createdAt: createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await fs.writeFile(filePath, JSON.stringify(memory, null, 2), 'utf-8');
  return memory;
}

/** Delete a memory note. Returns false when it does not exist. */
export async function deleteMemoryNote(name: string): Promise<boolean> {
  if (!isValidMemoryName(name)) throw new Error('Invalid memory name');
  try {
    await fs.unlink(path.join(MEMORIES_DIR, `${name}.json`));
    return true;
  } catch (err: any) {
    if (err?.code === 'ENOENT') return false;
    throw err;
  }
}

/** Same validation as routes/user.ts memory routes. */
export function isValidMemoryName(name: string): boolean {
  return Boolean(name) && !name.includes('/') && !name.includes('\\') && name !== '..' && name !== '.';
}

// ── naming helpers (ported from chat-list/tools/siege/memory.ts) ──

const slugifyTitle = (title: string): string =>
  (title || '')
    .trim()
    .replace(/[\s/\\:*?"<>|.#]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50);

/** Date-prefixed readable key: "20260510_部署流程_a3f2" — used as the file name. */
export function genMemoryName(title?: string): string {
  const d = new Date();
  const pad = (n: number, l = 2) => String(n).padStart(l, '0');
  const date = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const rand = Math.random().toString(36).slice(2, 6);
  const slug = slugifyTitle(title) || 'note';
  return `${date}_${slug}_${rand}`;
}

/**
 * Build the recent-notes summary injected into the agent-loop system prompt
 * (titles + dates + tags only, full text read via siege "memory read <id>").
 * Ported from chat-list/tools/siege/memory.ts buildMemorySummary.
 */
export async function buildMemorySummary(limit = 5): Promise<string> {
  try {
    const all = await listMemoryNotes();
    const recent = all
      .filter((m) => m.name !== PROFILE_KEY)
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
      .slice(0, limit);
    if (recent.length === 0) return '';
    const lines = recent.map((m) => {
      const title = m.title || (m.content || '').slice(0, 30);
      const tags = m.tags && m.tags.length > 0 ? ` (${m.tags.map((t) => `#${t}`).join(' ')})` : '';
      const d = m.createdAt ? new Date(m.createdAt) : null;
      const dateStr = d && !isNaN(d.getTime())
        ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        : '';
      return `- ${dateStr} | ${title}${tags}`;
    });
    return `## Memory Notes (recent ${recent.length}, summaries only)\n${lines.join('\n')}\nIf any note looks relevant to the current task, use \`siege "memory search <query>"\` to find the id, then \`siege "memory read <id>"\` to read its full content.`;
  } catch (e) {
    console.error('buildMemorySummary: failed', e);
    return '';
  }
}

