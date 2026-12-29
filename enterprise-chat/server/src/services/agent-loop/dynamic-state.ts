/**
 * Per-session dynamic tool/skill state for lazy tool loading (server port of
 * the frontend ChatPluginBase dynamicTools mechanism):
 * - dynamicTools: tools installed via `siege "tool install <name>"`, LRU-capped
 * - dynamicToolMeta: installedAt/lastUsedAt per tool (LRU eviction)
 * - dynamicSkills: skills installed via `siege "skill install <name>"`, their
 *   instructions are injected into the system prompt
 *
 * State persists to the `session_tool_states` table (one row per session, the
 * whole DynamicState serialized into `data`) so installs survive run
 * boundaries and server restarts. Reads go through an in-memory Map cache;
 * `loadDynamicState(sessionId)` is the async warm-up that pulls the row into
 * the cache — the sync accessors only ever read the cache. Legacy JSON files
 * under ~/.Sally/agent-loop-state/ are imported once on first load.
 * @module services/agent-loop/dynamic-state
 */

import fsSync from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { DATA_DIR } from '../../constants/paths';
import SessionToolState from '../../models/session_tool_states';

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
export const DEFAULT_TOOLS = [
  'file_read', 'file_edit', 'shell', 'create_images',
  'pdf_list_comments', 'pdf_add_comments', 'pdf_remove_comment',
  // Sub-agent delegation: always installed when the client pool declares it
  // (docs/agent-loop-sub-agent-delegate-design.md §5.2 — sub-agent pools omit it,
  // which caps nesting at depth 1).
  'delegate',
];

/** Legacy pre-DB storage location, only used for the one-time import. */
const LEGACY_STATE_DIR = path.join(DATA_DIR, 'agent-loop-state');

const states = new Map<string, DynamicState>();

function emptyState(): DynamicState {
  return { dynamicTools: [], dynamicToolMeta: {}, dynamicSkills: [] };
}

function legacyStateFile(sessionId: string): string {
  // Session ids are conversation ids from the client; keep them filesystem-safe.
  const safe = sessionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'default';
  return path.join(LEGACY_STATE_DIR, `${safe}.json`);
}

/** Parse a raw DynamicState blob; anything malformed yields an empty state. */
function parseState(raw: unknown): DynamicState {
  const state = emptyState();
  if (raw && typeof raw === 'object') {
    const parsed = raw as Partial<DynamicState>;
    if (Array.isArray(parsed.dynamicTools)) state.dynamicTools = parsed.dynamicTools;
    if (parsed.dynamicToolMeta && typeof parsed.dynamicToolMeta === 'object') {
      state.dynamicToolMeta = parsed.dynamicToolMeta as DynamicState['dynamicToolMeta'];
    }
    if (Array.isArray(parsed.dynamicSkills)) state.dynamicSkills = parsed.dynamicSkills;
  }
  return state;
}

/**
 * Sync cache accessor. Only reads the in-memory Map; never touches the DB.
 * Call `loadDynamicState(sessionId)` first (the loop does this at run start)
 * so the cache is warm — otherwise this returns a fresh empty state, the same
 * as the old behavior when no file existed.
 */
export function getDynamicState(sessionId: string): DynamicState {
  let state = states.get(sessionId);
  if (!state) {
    state = emptyState();
    states.set(sessionId, state);
  }
  return state;
}

/**
 * Async warm-up: load the persisted state for a session into the in-memory
 * cache. Reads the `session_tool_states` row; if absent, falls back to the
 * legacy JSON file and imports it into the DB (one-time migration). Awaited
 * once per run in AgentLoop.run().
 */
export async function loadDynamicState(sessionId: string): Promise<DynamicState> {
  const cached = states.get(sessionId);
  if (cached) return cached;
  let state: DynamicState | undefined;
  try {
    const row = await SessionToolState.findOne({ where: { sessionId } });
    if (row) state = parseState(row.get('data'));
  } catch (err) {
    console.warn('[agent-loop] dynamic-state DB load failed:', err);
  }
  if (!state) {
    // No DB row yet: try the legacy JSON file and import it.
    state = readLegacyState(sessionId);
    if (state) void persist(sessionId, state);
  }
  if (!state) state = emptyState();
  states.set(sessionId, state);
  return state;
}

/** Read the legacy ~/.Sally/agent-loop-state/<sessionId>.json, if present. */
function readLegacyState(sessionId: string): DynamicState | undefined {
  try {
    const raw = fsSync.readFileSync(legacyStateFile(sessionId), 'utf-8');
    return parseState(JSON.parse(raw));
  } catch {
    return undefined; // first run, or unreadable file — start fresh
  }
}

/**
 * Fire-and-forget persist: upsert the session's state row. Failures are
 * logged and swallowed (state is an optimization, same policy as before).
 * Writes are serialized per session so concurrent mutations cannot interleave.
 */
const persistChains = new Map<string, Promise<void>>();

function persist(sessionId: string, state: DynamicState): Promise<void> {
  const prev = persistChains.get(sessionId) ?? Promise.resolve();
  const next = prev
    .then(async () => {
      const existing = await SessionToolState.findOne({ where: { sessionId } });
      if (existing) {
        existing.set('data', state);
        await existing.save();
      } else {
        await SessionToolState.create({ sessionId, data: JSON.stringify(state) } as any);
      }
    })
    .catch((err) => {
      console.warn('[agent-loop] dynamic-state persist failed:', err);
    })
    .finally(() => {
      if (persistChains.get(sessionId) === next) persistChains.delete(sessionId);
    });
  persistChains.set(sessionId, next);
  return next;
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
  void persist(sessionId, state);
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
  void persist(sessionId, state);
  return { installed: true, evicted };
}

export function uninstallDynamicTool(sessionId: string, name: string): boolean {
  const state = getDynamicState(sessionId);
  if (!state.dynamicTools.includes(name)) return false;
  state.dynamicTools = state.dynamicTools.filter((t) => t !== name);
  delete state.dynamicToolMeta[name];
  void persist(sessionId, state);
  return true;
}

/**
 * Drop the session's state from the cache and the DB (plus the legacy file,
 * for manual cleanup of pre-DB installs).
 */
export async function clearPersistedState(sessionId: string): Promise<void> {
  states.delete(sessionId);
  try {
    await SessionToolState.destroy({ where: { sessionId } });
  } catch (err) {
    console.warn('[agent-loop] dynamic-state clear failed:', err);
  }
  try {
    await fsp.unlink(legacyStateFile(sessionId));
  } catch {
    // ignore
  }
}
