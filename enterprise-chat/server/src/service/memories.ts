/**
 * Unified per-user memory-note store (enterprise).
 *
 * Storage is the database (`user_memories` table, keyed by email) — the SAME
 * store the web API uses (routes/user.ts add/get/remove_memory), so notes
 * written by the agent (siege "memory ...") and notes written from the UI
 * converge on one per-user list. The desktop-era JSON files in MEMORIES_DIR
 * are shared across users and have no owner; they are merged READ-ONLY into
 * listings when the same name is not in the DB yet (mirrors get_memories).
 * @module service/memories
 */

import UserMemory, { type UserMemoryModel } from '../models/user_memories';
import {
  listMemoryNotes,
  readMemoryNote,
  deleteMemoryNote,
  isValidMemoryName,
  PROFILE_KEY,
  type MemoryNote,
} from './memories-dir';

export type { MemoryNote };

/** Map a DB row to the MemoryNote shape used by siege and the web API. */
function rowToNote(row: UserMemoryModel): MemoryNote {
  const data = row.get({ plain: true }) as {
    name: string;
    title?: string | null;
    content: string;
    tags?: string[] | null;
    createdAt?: Date | null;
    updatedAt?: Date | null;
  };
  return {
    name: data.name,
    content: data.content,
    title: data.title || undefined,
    tags: data.tags && data.tags.length > 0 ? data.tags : undefined,
    createdAt: data.createdAt ? new Date(data.createdAt).toISOString() : undefined,
    updatedAt: data.updatedAt ? new Date(data.updatedAt).toISOString() : undefined,
  };
}

/** List the user's memory notes (DB) plus legacy shared files not yet in the DB. */
export async function listUserMemories(email: string): Promise<MemoryNote[]> {
  const rows = await UserMemory.findAll({
    where: { email },
    order: [['createdAt', 'DESC']],
  });
  const notes = rows.map(rowToNote);
  const dbNames = new Set(notes.map((n) => n.name));
  // Legacy file-based records (pre-DB, shared across users): read-only merge.
  const legacy = await listMemoryNotes();
  for (const note of legacy) {
    if (!dbNames.has(note.name)) notes.push(note);
  }
  notes.sort((a, b) => {
    const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return dateB - dateA;
  });
  return notes;
}

/** Read one memory note: DB first, legacy file fallback. Null when missing. */
export async function readUserMemory(email: string, name: string): Promise<MemoryNote | null> {
  if (!isValidMemoryName(name)) return null;
  const row = await UserMemory.findOne({ where: { email, name } });
  if (row) return rowToNote(row);
  return readMemoryNote(name);
}

/**
 * Create or update a memory note in the DB (upsert by name, same semantics
 * as routes/user.ts add_memory). When a legacy file with the same name
 * exists, the DB record supersedes it from now on (get_memories/list dedupe
 * by name, so the file is no longer listed).
 */
export async function writeUserMemory(email: string, note: MemoryNote): Promise<MemoryNote> {
  if (!isValidMemoryName(note.name)) {
    throw new Error('Invalid memory name');
  }
  const existing = await UserMemory.findOne({ where: { email, name: note.name } });
  if (existing) {
    await existing.update({
      content: note.content,
      title: note.title !== undefined ? note.title : existing.title,
      tags: note.tags !== undefined ? note.tags : existing.tags,
    });
    return rowToNote(existing);
  }
  const created = await UserMemory.create({
    name: note.name,
    content: note.content,
    title: note.title !== undefined ? note.title : note.content.slice(0, 30),
    tags: note.tags || null,
    email,
    ...(note.createdAt ? { createdAt: new Date(note.createdAt) } : {}),
  } as any);
  return rowToNote(created);
}

/**
 * Delete a memory note: DB first; falls back to the legacy file when the
 * record was never written to the DB (same as routes/user.ts remove_memory).
 * Returns false when nothing was deleted.
 */
export async function deleteUserMemory(email: string, name: string): Promise<boolean> {
  if (!isValidMemoryName(name)) throw new Error('Invalid memory name');
  const deleted = await UserMemory.destroy({ where: { email, name } });
  if (deleted > 0) return true;
  return deleteMemoryNote(name);
}

/**
 * Build the recent-notes summary injected into the agent-loop system prompt
 * (titles + dates + tags only, full text read via siege "memory read <id>").
 * Per-user: only the run owner's DB notes plus the legacy shared files.
 */
export async function buildUserMemorySummary(email: string | undefined, limit = 5): Promise<string> {
  if (!email) return '';
  try {
    const all = await listUserMemories(email);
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
    console.error('buildUserMemorySummary: failed', e);
    return '';
  }
}
