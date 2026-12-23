/**
 * Local user config file: ~/.Sally/config.json (desktop, single user per
 * machine — no admin console, so the client edits this file directly).
 *
 * Structure (only known keys are honored; unknown fields are ignored):
 *   { "agent": { "maxSteps": 80 } }
 *
 * Resolution priority for agent defaults: config.json > AGENT_LOOP_MAX_STEPS
 * env > built-in fallback (loop's DEFAULT_MAX_STEPS). The file lives OUTSIDE
 * the agent sandbox (project root + skills dir), so the agent cannot rewrite
 * its own settings via file tools.
 * @module service/local-config
 */

import fs from 'fs/promises';
import path from 'path';
import os from 'os';

/** Local config file, sibling of the skills/memories stores under ~/.Sally. */
export const LOCAL_CONFIG_FILE = path.join(os.homedir(), '.Sally', 'config.json');

/** Skeleton written on first run so the user can discover the file and its shape. */
const SKELETON = { agent: {} };

interface LocalConfig {
  agent?: { maxSteps?: unknown } & Record<string, unknown>;
}

/**
 * Read + validate the config file. Never throws: any I/O or parse error
 * yields {} (with a warning) and resolution falls through to the next source.
 */
async function readLocalConfig(): Promise<LocalConfig> {
  try {
    const raw = await fs.readFile(LOCAL_CONFIG_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err: any) {
    if (err?.code !== 'ENOENT') {
      console.warn(`[local-config] failed to read ${LOCAL_CONFIG_FILE}, ignoring:`, err?.message ?? err);
    }
    return {};
  }
}

/**
 * Write the skeleton config on first run (best-effort: a read-only home or
 * concurrent write must never break a run). Existing files are left untouched.
 */
async function ensureConfigFile(): Promise<void> {
  try {
    // O_EXCL-equivalent: only create when missing, never overwrite.
    await fs.writeFile(LOCAL_CONFIG_FILE, JSON.stringify(SKELETON, null, 2) + '\n', { flag: 'wx' });
    console.log(`[local-config] created default config at ${LOCAL_CONFIG_FILE}`);
  } catch (err: any) {
    if (err?.code !== 'EEXIST' && err?.code !== 'ENOENT') {
      console.warn(`[local-config] could not create ${LOCAL_CONFIG_FILE}:`, err?.message ?? err);
    }
  }
}

/**
 * Default per-run agent step cap when the client does not send one:
 * config.json agent.maxSteps > AGENT_LOOP_MAX_STEPS env > built-in default.
 * Reads the file per call (once per run start) so edits take effect without
 * a restart. On first run, seeds the skeleton file for discoverability.
 */
export async function resolveDefaultMaxSteps(builtInDefault: number): Promise<number> {
  const config = await readLocalConfig();
  void ensureConfigFile();
  const raw = config.agent?.maxSteps;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.floor(raw);
  }
  if (raw !== undefined) {
    console.warn(`[local-config] invalid agent.maxSteps (${JSON.stringify(raw)}), falling back`);
  }
  const envRaw = Number(process.env.AGENT_LOOP_MAX_STEPS);
  if (Number.isFinite(envRaw) && envRaw > 0) return Math.floor(envRaw);
  return builtInDefault;
}

// ── Admin UI read/write (web-admin Agent settings page) ──────────────

/** What the admin settings page shows: the file value plus its resolution source. */
export interface AgentSettings {
  /** agent.maxSteps as stored in config.json; null when unset. */
  maxSteps: number | null;
  /** The effective default after the full resolution chain. */
  effectiveDefault: number;
  /** Where effectiveDefault comes from: config file, env, or the built-in constant. */
  source: 'config' | 'env' | 'default';
}

export async function readAgentSettings(builtInDefault: number): Promise<AgentSettings> {
  const config = await readLocalConfig();
  const raw = config.agent?.maxSteps;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return { maxSteps: Math.floor(raw), effectiveDefault: Math.floor(raw), source: 'config' };
  }
  const envRaw = Number(process.env.AGENT_LOOP_MAX_STEPS);
  if (Number.isFinite(envRaw) && envRaw > 0) {
    return { maxSteps: null, effectiveDefault: Math.floor(envRaw), source: 'env' };
  }
  return { maxSteps: null, effectiveDefault: builtInDefault, source: 'default' };
}

/**
 * Write agent.maxSteps into config.json, preserving every other field
 * (unknown keys and agent sub-keys). `null` clears the value so resolution
 * falls through to env / built-in default.
 */
export async function writeAgentMaxSteps(value: number | null): Promise<void> {
  await updateAgentSection((agent) => {
    if (value === null) {
      delete agent.maxSteps;
    } else {
      agent.maxSteps = value;
    }
  });
  console.log(`[local-config] agent.maxSteps ${value === null ? 'cleared' : `set to ${value}`} in ${LOCAL_CONFIG_FILE}`);
}

// ── Extra writable dirs (sandbox roots beyond workspace + project) ────────

/** Hard cap so a stray paste can't explode the sandbox root list. */
const MAX_EXTRA_DIRS = 20;

/**
 * Validate + normalize a candidate extraWritableDirs list: absolute paths
 * only, resolved, deduped, capped. Throws with a user-facing reason when the
 * list is rejected. Roots that would hand the agent its own permission store
 * are rejected (the home dir itself, the ~/.Sally config root —
 * config.json/permissions.json live there — and filesystem roots).
 */
export function normalizeWritableDirs(dirs: unknown): string[] {
  if (!Array.isArray(dirs)) throw new Error('extraWritableDirs must be an array of absolute paths');
  if (dirs.length > MAX_EXTRA_DIRS) throw new Error(`at most ${MAX_EXTRA_DIRS} directories are allowed`);
  const configRoot = path.dirname(LOCAL_CONFIG_FILE);
  const seen = new Set<string>();
  for (const raw of dirs) {
    if (typeof raw !== 'string' || raw.trim() === '') {
      throw new Error('each entry must be a non-empty path string');
    }
    const candidate = raw.trim();
    if (!path.isAbsolute(candidate)) {
      throw new Error(`"${candidate}" is not an absolute path`);
    }
    const resolved = path.resolve(candidate);
    if (resolved === path.parse(resolved).root) {
      throw new Error(`"${resolved}" is a filesystem root and cannot be granted`);
    }
    if (resolved === configRoot) {
      throw new Error('the Sally config directory cannot be granted (it holds config.json and the permission store)');
    }
    if (resolved === os.homedir()) {
      throw new Error('the home directory itself cannot be granted; grant specific subdirectories instead');
    }
    seen.add(resolved);
  }
  return [...seen];
}

/** Extra writable roots currently stored in config.json (invalid entries are dropped). */
export async function readExtraWritableDirs(): Promise<string[]> {
  const config = await readLocalConfig();
  try {
    return normalizeWritableDirs(config.agent?.extraWritableDirs);
  } catch {
    // malformed/forbidden entries in the file → treat as none instead of breaking every run
    return [];
  }
}

/**
 * Replace agent.extraWritableDirs in config.json, preserving every other
 * field. Validation runs first; a rejected list throws (the route turns the
 * message into a 4xx-ish response) and leaves the file untouched.
 */
export async function writeExtraWritableDirs(dirs: unknown): Promise<string[]> {
  const result = normalizeWritableDirs(dirs);
  await updateAgentSection((agent) => {
    if (result.length === 0) {
      delete agent.extraWritableDirs;
    } else {
      agent.extraWritableDirs = result;
    }
  });
  console.log(`[local-config] agent.extraWritableDirs set to ${result.length} dir(s) in ${LOCAL_CONFIG_FILE}`);
  return result;
}

/** Read-modify-write the agent section of config.json, preserving unknown fields. */
async function updateAgentSection(patch: (agent: Record<string, unknown>) => void): Promise<void> {
  let config: Record<string, unknown> = {};
  try {
    const raw = await fs.readFile(LOCAL_CONFIG_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') config = parsed;
  } catch {
    // missing or unparseable → start from a fresh object (skeleton is re-seeded)
  }
  const agent = { ...((config.agent as Record<string, unknown>) ?? {}) };
  patch(agent);
  const merged = { ...config, agent };
  await fs.mkdir(path.dirname(LOCAL_CONFIG_FILE), { recursive: true });
  await fs.writeFile(LOCAL_CONFIG_FILE, JSON.stringify(merged, null, 2) + '\n', 'utf-8');
}
