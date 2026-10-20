import path from 'path';
import fs from 'fs';
import fsp from 'fs/promises';
import {
  createEnterprisePathSandbox,
  isSubPath as isSubPathShared,
  resolveStrictProjectPath,
  SandboxPathError,
} from 'agent-loop-sandbox';

/** Re-export for future server-side agent-loop tool wiring. */
export { createEnterprisePathSandbox };
import { DATA_DIR } from '../constants/paths';
import Project from '../models/projects';

/**
 * Enterprise multi-user sandbox utilities.
 *
 * Every authenticated user owns a private workspace directory:
 *   {DATA_DIR}/workspaces/{slugified-email}/
 *
 * All project directories live inside the user's sandbox:
 *   {sandbox}/projects/{slugified-name}/
 * and the "Default Project" (id === 0) maps to:
 *   {sandbox}/default/
 *
 * No route may touch any path outside the sandbox. This module is the
 * single source of truth for sandbox resolution and path confinement.
 */

const WORKSPACES_DIR = path.join(DATA_DIR, 'workspaces');

export function httpError(statusCode: number, message: string): Error {
  const err: any = new Error(message);
  err.statusCode = statusCode;
  return err;
}

/**
 * Convert an email (or arbitrary name) into a filesystem-safe slug.
 */
export function slugifyEmail(email: string): string {
  return (
    email
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'user'
  );
}

/** Case-insensitive subpath check (shared with agent-loop-sandbox). */
export function isSubPath(parent: string, child: string): boolean {
  return isSubPathShared(parent, child, fs.realpathSync);
}

/**
 * Get (and ensure the existence of) the sandbox root for a user.
 */
export async function getUserSandboxRoot(email: string): Promise<string> {
  const root = path.join(WORKSPACES_DIR, slugifyEmail(email));
  await fsp.mkdir(root, { recursive: true });
  return root;
}

/**
 * Resolve the project root directory for a user, enforcing sandbox confinement.
 *
 * - projectId === 0 (Default Project) → {sandbox}/default/
 * - projectId > 0 → the project's stored path, which MUST be inside the
 *   user's sandbox (guards against legacy/tampered DB records).
 *
 * @throws Error with statusCode (403/404/400) for HTTP error codes.
 */
export async function resolveProjectRootForUser(
  projectId: number,
  email: string
): Promise<string> {
  const sandboxRoot = await getUserSandboxRoot(email);

  if (Number(projectId) === 0) {
    const root = path.join(sandboxRoot, 'default');
    await fsp.mkdir(root, { recursive: true });
    return root;
  }

  const project = await Project.findOne({ where: { id: projectId, email } });
  if (!project) {
    throw httpError(404, 'Project not found');
  }
  if (!project.path) {
    throw httpError(400, 'Project has no local storage path configured');
  }

  const resolved = path.resolve(project.path);
  if (!isSubPath(sandboxRoot, resolved)) {
    throw httpError(403, 'Project path is outside the user sandbox');
  }

  // Defense in depth: resolve symlinks on the project root itself and
  // make sure the real location is still inside the sandbox.
  try {
    const real = fs.realpathSync(resolved);
    if (!isSubPath(sandboxRoot, real)) {
      throw httpError(403, 'Project path escapes the user sandbox via symlink');
    }
  } catch (err: any) {
    if (err?.statusCode) throw err;
    // Not found yet — will be created below.
  }

  await fsp.mkdir(resolved, { recursive: true });
  return resolved;
}

/**
 * Create a unique project directory inside the user's sandbox and return it.
 * The directory name is derived from the project name.
 */
export async function createProjectDirectory(email: string, name: string): Promise<string> {
  const sandboxRoot = await getUserSandboxRoot(email);
  const projectsRoot = path.join(sandboxRoot, 'projects');
  await fsp.mkdir(projectsRoot, { recursive: true });

  const base = slugifyEmail(name) || 'project';
  let dir = path.join(projectsRoot, base);
  let i = 1;
  while (fs.existsSync(dir)) {
    dir = path.join(projectsRoot, `${base}-${i}`);
    i += 1;
  }
  await fsp.mkdir(dir, { recursive: true });
  return dir;
}

/**
 * Strict project-relative path resolution for the enterprise server.
 *
 * Unlike the desktop `resolveProjectPath`, absolute paths OUTSIDE the
 * project root are rejected (403) instead of being allowed through.
 *
 * Supported forms:
 * - "/"                 → project root
 * - "docs/a.md"         → relative to project root
 * - "/docs/a.md"        → project-relative convention (leading "/" stripped)
 * - "{root}/docs/a.md"  → absolute path inside the project root
 *
 * @throws Error with statusCode 403 on path traversal / escape attempts.
 */
export function resolveSandboxPath(root: string, filePath: string): string {
  try {
    return resolveStrictProjectPath(root, filePath, { realpathSync: fs.realpathSync });
  } catch (err) {
    if (err instanceof SandboxPathError) {
      throw httpError(err.statusCode, err.message);
    }
    throw err;
  }
}
