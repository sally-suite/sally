/**
 * Windows ACL confinement for the desk shell tool, backed by the official
 * DeepSeek Harness runner (`@deepseek-ai/dsh-sandbox-windows-acl`, MIT): a
 * WRITE_RESTRICTED token (kernel two-pass access check) + Low integrity
 * label + capability-SID write grants confine writes to the workspace
 * directory and a private temp root — "project folder only" for writes.
 *
 * The runner is a standalone ESM script spawned as a separate Node
 * subprocess (never imported into the host CJS bundle). In its standalone
 * mode (no --write-sid/--temp-write-sid pair) it self-manages grants: it
 * materializes the standing workspace ACE (idempotent, exact-ACE skip after
 * the first run), creates a random private temp child per invocation,
 * rewrites TMP/TEMP, and removes the child on exit.
 *
 * Availability is honest: anything missing (package not installed, kill
 * switch set, workspace dir absent) → null and the caller falls back to the
 * unrestricted path. DSH runner failures print `windows-acl-run: <detail>`
 * and exit 127 — the caller classifies that as sandbox breakage, not denial.
 * @module shell-sandbox/win32-acl
 */

import fsSync from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';

/** Runner subprocess descriptor for child_process.spawn. */
export interface Win32AclSpawn {
  execPath: string;
  args: string[];
  env: NodeJS.ProcessEnv;
  cwd: string;
}

/** Set SHELL_WIN_ACL=off to disable the runner path (honest fallback). */
function enabled(): boolean {
  return process.env.SHELL_WIN_ACL !== 'off';
}

let cachedRunnerPath: string | null | undefined;

/**
 * Resolve the runner script path. Null on non-Windows, when disabled, or
 * when the package is not installed (deps materialize on the Windows build
 * machine; the dev Mac cannot run desk's npm install — pre-existing
 * platform-pin issue). Memoized per process.
 */
export function resolveWin32AclRunner(): string | null {
  if (process.platform !== 'win32' || !enabled()) return null;
  if (cachedRunnerPath !== undefined) return cachedRunnerPath;
  try {
    const require = createRequire(__filename);
    cachedRunnerPath = require.resolve('@deepseek-ai/dsh-sandbox-windows-acl/runner');
  } catch {
    cachedRunnerPath = null;
  }
  return cachedRunnerPath;
}

/** Pure argv/env assembly (exported for non-Windows smoke tests). */
export function assembleRunnerArgs(
  runnerPath: string,
  opts: { command: string; workspace: string; tempRoot: string; cwd: string; baseEnv?: NodeJS.ProcessEnv },
): { args: string[]; env: NodeJS.ProcessEnv } {
  const args = [
    runnerPath,
    '--workspace', opts.workspace,
    '--temp', opts.tempRoot,
    '--mode', 'workspace-write',
    '--',
    'powershell.exe', '-NoProfile', '-NonInteractive', '-Command', opts.command,
  ];
  // Package-manager default caches live under %LocalAppData% — outside the
  // workspace, so they would be denied; redirect them into the persistent
  // temp root (the runner deletes only its random private child, not the
  // root). pip/uv cover the Python ecosystems (uv pip install and uv sync
  // both honor UV_CACHE_DIR).
  const env: NodeJS.ProcessEnv = {
    ...(opts.baseEnv ?? process.env),
    // The desk server itself is Electron-as-Node; without this flag spawning
    // execPath would launch a full Electron instance instead of Node.
    ELECTRON_RUN_AS_NODE: '1',
    npm_config_cache: path.join(opts.tempRoot, 'npm'),
    PIP_CACHE_DIR: path.join(opts.tempRoot, 'pip'),
    UV_CACHE_DIR: path.join(opts.tempRoot, 'uv'),
  };
  return { args, env };
}

/**
 * Build a confined spawn for one shell command. Null = no confinement
 * (runner unresolvable, disabled, or workspace dir missing) — the caller
 * runs the command unconstrained and must not pretend otherwise.
 */
export function buildWin32AclSpawn(opts: {
  command: string;
  workspace: string | null;
  cwd: string;
  /** Caller's environment (e.g. the desk UTF-8/registry-PATH env); defaults
   * to process.env. */
  baseEnv?: NodeJS.ProcessEnv;
}): Win32AclSpawn | null {
  const runnerPath = resolveWin32AclRunner();
  if (!runnerPath) return null;
  const workspace = opts.workspace ?? path.join(os.homedir(), '.Sally');
  try {
    if (!fsSync.statSync(workspace).isDirectory()) return null;
  } catch {
    return null;
  }
  const tempRoot = path.join(os.tmpdir(), 'sally-acl');
  try {
    fsSync.mkdirSync(tempRoot, { recursive: true });
  } catch {
    return null;
  }
  const { args, env } = assembleRunnerArgs(runnerPath, {
    command: opts.command,
    workspace,
    tempRoot,
    cwd: opts.cwd,
    baseEnv: opts.baseEnv,
  });
  return { execPath: process.execPath, args, env, cwd: opts.cwd };
}
