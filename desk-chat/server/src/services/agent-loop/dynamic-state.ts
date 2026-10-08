/**
 * Per-session dynamic tool/skill state for lazy tool loading (server port of
 * the frontend ChatPluginBase dynamicTools mechanism):
 * - dynamicTools: tools installed via `siege "tool install <name>"`, LRU-capped
 * - dynamicToolMeta: installedAt/lastUsedAt per tool (LRU eviction)
 * - dynamicSkills: skills installed via `siege "skill install <name>"`, their
 *   instructions are injected into the system prompt
 *
 * State persists to ~/.Sally/agent-loop-state/<sessionId>.json so installs
 * survive run boundaries and server restarts (the frontend kept this on the
 * plugin instance; the server is stateless, so it must persist explicitly).
 * @module services/agent-loop/dynamic-state
 */

import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import os from 'os';

export interface DynamicToolMeta {
  installedAt: number;
  lastUsedAt: number;
}

export interface DynamicSkill {
  name: string;
  instruction: string;
}

export interface DynamicState {
  dynamicTools: string[];
  dynamicToolMeta: Record<string, DynamicToolMeta>;
  dynamicSkills: DynamicSkill[];
}

/** Max concurrently installed lazy tools (same as the frontend). */
export const MAX_DYNAMIC_TOOLS = 5;

/**
 * Tools always installed at run start, regardless of pool order. Chosen to
 * cover read/write/execute so everyday tasks need no siege install round-trip:
 * - file_read: inspect files and directories
 * - file_edit: create and modify files
 * - shell: search, batch operations, CLI commands
 * Everything else in the pool (file_map, markdown_to_word, pdf_to_image,
 * analyze_image, MCP tools, ...) is loaded on demand via siege.
 */
export const DEFAULT_TOOLS = ['file_read', 'file_edit', 'shell'];

const STATE_DIR = path.join(os.homedir(), '.Sally', 'agent-loop-state');

const states = new Map<string, DynamicState>();

function emptyState(): DynamicState {
  return { dynamicTools: [], dynamicToolMeta: {}, dynamicSkills: [] };
}

function stateFile(sessionId: string): string {
  // Session ids are conversation ids from the client; keep them filesystem-safe.
  const safe = sessionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'default';
  return path.join(STATE_DIR, `${safe}.json`);
}

export function getDynamicState(sessionId: string): DynamicState {
  let state = states.get(sessionId);
  if (!state) {
    state = emptyState();
    try {
      const raw = fsSync.readFileSync(stateFile(sessionId), 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.dynamicTools)) state.dynamicTools = parsed.dynamicTools;
      if (parsed.dynamicToolMeta && typeof parsed.dynamicToolMeta === 'object') state.dynamicToolMeta = parsed.dynamicToolMeta;
      if (Array.isArray(parsed.dynamicSkills)) state.dynamicSkills = parsed.dynamicSkills;
    } catch {
      // first run for this session, or unreadable file — start fresh
    }
    states.set(sessionId, state);
  }
  return state;
}

/** Atomic-ish write; failures are logged and swallowed (state is an optimization). */
function persist(sessionId: string, state: DynamicState): void {
  try {
    fsSync.mkdirSync(STATE_DIR, { recursive: true });
    const tmp = `${stateFile(sessionId)}.${process.pid}.tmp`;
    fsSync.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf-8');
    fsSync.renameSync(tmp, stateFile(sessionId));
  } catch (err) {
    console.warn('[agent-loop] dynamic-state persist failed:', err);
  }
}

/** Update the LRU timestamp when an installed dynamic tool is called. */
export function touchDynamicTool(sessionId: string, name: string): void {
  const state = getDynamicState(sessionId);
  if (!state.dynamicTools.includes(name)) return;
  const meta = state.dynamicToolMeta[name];
  state.dynamicToolMeta[name] = {
    installedAt: meta?.installedAt ?? Date.now(),
    lastUsedAt: Date.now(),
  };
  persist(sessionId, state);
}

/**
 * Install a lazy tool with LRU eviction at the cap. Mirrors the frontend
 * siege tool install logic (evict least-recently-used when full).
 */
export function installDynamicTool(sessionId: string, name: string): { installed: boolean; evicted?: string } {
  const state = getDynamicState(sessionId);
  if (state.dynamicTools.includes(name)) {
    touchDynamicTool(sessionId, name);
    return { installed: false };
  }
  let evicted: string | undefined;
  if (state.dynamicTools.length >= MAX_DYNAMIC_TOOLS) {
    const removable = state.dynamicTools
      .map((toolName) => ({
        name: toolName,
        score: state.dynamicToolMeta[toolName]?.lastUsedAt ?? state.dynamicToolMeta[toolName]?.installedAt ?? 0,
      }))
      .sort((a, b) => a.score - b.score);
    evicted = removable[0]?.name;
    if (evicted) {
      state.dynamicTools = state.dynamicTools.filter((t) => t !== evicted);
      delete state.dynamicToolMeta[evicted];
    }
  }
  const now = Date.now();
  state.dynamicTools = [...state.dynamicTools, name];
  state.dynamicToolMeta[name] = { installedAt: now, lastUsedAt: now };
  persist(sessionId, state);
  return { installed: true, evicted };
}

export function uninstallDynamicTool(sessionId: string, name: string): boolean {
  const state = getDynamicState(sessionId);
  if (!state.dynamicTools.includes(name)) return false;
  state.dynamicTools = state.dynamicTools.filter((t) => t !== name);
  delete state.dynamicToolMeta[name];
  persist(sessionId, state);
  return true;
}

/** fs helper kept for tests/manual cleanup. */
export async function clearPersistedState(sessionId: string): Promise<void> {
  states.delete(sessionId);
  try {
    await fs.unlink(stateFile(sessionId));
  } catch {
    // ignore
  }
}
