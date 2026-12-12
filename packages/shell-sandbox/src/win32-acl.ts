/**
 * Windows ACL confinement for the desk shell tool, backed by the official
 * DeepSeek Harness library (`@deepseek-ai/dsh-sandbox-windows-acl`, MIT): a
 * WRITE_RESTRICTED token (kernel two-pass access check) + Low integrity
 * label + capability-SID write grants confine writes to the writable roots
 * (workspace + project directory) and a private temp root — "workspace or
 * project only" for writes. Reads are NOT fenced (inherent to
 * WRITE_RESTRICTED; disclosed as enforcement fact).
 *
 * Execution goes through Sally's own thin ESM wrapper runner
 * (`win32-acl-runner.mjs`, package root) spawned as a separate Node
 * subprocess — the upstream runner script accepts a single `--workspace`,
 * while the library (`AclSandbox`) natively supports multiple writableDirs
 * with one capability-SID allowlist. The wrapper self-manages grants
 * (standing per-root ACEs, per-invocation private temp child, removed on
 * exit).
 *
 * Availability is honest: anything missing (package not installed, wrapper
 * file absent, kill switch set, no existing writable root, temp overlapping
 * a root) → null and the caller falls back to the unrestricted path. Runner
 * failures print `windows-acl-run: <detail>` and exit 127 — the caller
 * classifies that as sandbox breakage, not denial.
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

let cachedLaunch: { wrapper: string; aclEntry: string } | null | undefined;

/**
 * Resolve Sally's wrapper runner and the DSH ACL library entry. Null on
 * non-Windows, when disabled, or when either file is missing (the package
 * materializes on the install machine; the wrapper ships at the
 * shell-sandbox package root next to dist/). Memoized per process.
 */
export function resolveWin32AclLaunch(): { wrapper: string; aclEntry: string } | null {
  if (process.platform !== 'win32' || !enabled()) return null;
  if (cachedLaunch !== undefined) return cachedLaunch;
  cachedLaunch = null;
  try {
    const require = createRequire(__filename);
    const aclEntry = require.resolve('@deepseek-ai/dsh-sandbox-windows-acl');
    // Wrapper candidates: (1) package root when this file runs unbundled
    // (src/ via tsx → ../, dist/ → ../), (2) same directory when bundled
    // into the desk server bundle (build-bundle.mjs copies the wrapper next
    // to bundle.js; Resources/server/dist/win32-acl-runner.mjs).
    const wrapper =
      [path.join(__dirname, 'win32-acl-runner.mjs'), path.join(__dirname, '..', 'win32-acl-runner.mjs')]
        .find((candidate) => fsSync.existsSync(candidate)) ?? null;
    if (wrapper) cachedLaunch = { wrapper, aclEntry };
  } catch {
    // stays null — honest "no confinement available"
  }
  return cachedLaunch;
}

/** Windows-style containment/overlap test for two absolute paths. */
function pathsOverlap(a: string, b: string): boolean {
  const fa = a.toLowerCase();
  const fb = b.toLowerCase();
  return fa === fb || fa.startsWith(fb + path.sep) || fb.startsWith(fa + path.sep);
}

/** Pure argv/env assembly (exported for non-Windows smoke tests). */
export function assembleRunnerArgs(
  wrapperPath: string,
  aclEntry: string,
  opts: { command: string; workspaces: string[]; tempRoot: string; cwd: string; baseEnv?: NodeJS.ProcessEnv },
): { args: string[]; env: NodeJS.ProcessEnv } {
  const args: string[] = [wrapperPath, aclEntry];
  for (const workspace of opts.workspaces) {
    args.push('--workspace', workspace);
  }
  args.push(
    '--temp', opts.tempRoot,
    '--',
    'powershell.exe', '-NoProfile', '-NonInteractive', '-Command', opts.command,
  );
  // Package-manager default caches live under %LocalAppData% — outside the
  // writable roots, so they would be denied; redirect them into the persistent
  // temp root (the wrapper deletes only its random private child, not the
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
 * (runner unresolvable, disabled, no existing writable root, or temp root
 * overlapping a writable root) — the caller runs the command unconstrained
 * and must not pretend otherwise.
 */
export function buildWin32AclSpawn(opts: {
  command: string;
  /** Writable roots (workspace root + run's project directory). Null/undefined
   * entries, non-directories, and duplicates are dropped; at least one
   * existing directory must remain. */
  workspaces: (string | null | undefined)[];
  cwd: string;
  /** Caller's environment (e.g. the desk UTF-8/registry-PATH env); defaults
   * to process.env. */
  baseEnv?: NodeJS.ProcessEnv;
}): Win32AclSpawn | null {
  const launch = resolveWin32AclLaunch();
  if (!launch) return null;
  const roots: string[] = [];
  for (const candidate of opts.workspaces ?? []) {
    if (!candidate) continue;
    let abs: string;
    try {
      abs = path.resolve(candidate);
      if (!fsSync.statSync(abs).isDirectory()) continue;
    } catch {
      continue;
    }
    if (!roots.some((existing) => existing.toLowerCase() === abs.toLowerCase())) {
      roots.push(abs);
    }
  }
  if (roots.length === 0) return null;
  const tempRoot = path.join(os.tmpdir(), 'sally-acl');
  try {
    fsSync.mkdirSync(tempRoot, { recursive: true });
  } catch {
    return null;
  }
  // The private temp (created under tempRoot) must be disjoint from every
  // writable root — e.g. a project opened under %TEMP% would fail the
  // library's boundary check mid-flight; degrade honestly here instead.
  if (roots.some((root) => pathsOverlap(root, tempRoot))) return null;
  const { args, env } = assembleRunnerArgs(launch.wrapper, launch.aclEntry, {
    command: opts.command,
    workspaces: roots,
    tempRoot,
    cwd: opts.cwd,
    baseEnv: opts.baseEnv,
  });
  return { execPath: process.execPath, args, env, cwd: opts.cwd };
}
