/**
 * Legacy memory-note JSON files in MEMORIES_DIR (<name>.json) — the
 * desktop-era store (name, content, title, tags, createdAt, updatedAt).
 * The enterprise server stores memory notes in the user_memories DB table
 * (service/memories, per-user); these shared files are merged read-only
 * into listings until each record is written to the DB. Also hosts the
 * naming helpers (genMemoryName) shared with the DB store.
 * @module service/memories-dir
 */

import fs from 'fs/promises';
import path from 'path';
import { MEMORIES_DIR } from '../constants/paths';

export { MEMORIES_DIR };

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

/** Date-prefixed readable key: "20260510_部署流程_a3f2" — used as the note id. */
export function genMemoryName(title?: string): string {
  const d = new Date();
  const pad = (n: number, l = 2) => String(n).padStart(l, '0');
  const date = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const rand = Math.random().toString(36).slice(2, 6);
  const slug = slugifyTitle(title) || 'note';
  return `${date}_${slug}_${rand}`;
}

