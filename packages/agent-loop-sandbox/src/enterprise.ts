import path from 'path';
import { isSubPath, type RealpathSync } from './is-sub-path';
import type { PathSandbox, ResolvePathOptions } from './types';

export class SandboxPathError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export interface StrictProjectPathOptions {
  realpathSync?: RealpathSync;
  /**
   * Additional fully-accessible roots (read AND write) beside the project
   * root. Enterprise passes SKILLS_DIR: skills are a shared server store the
   * agent may create and modify during runs (siege install, file_edit on
   * SKILL.md, shell). Who may touch which project is enforced at the API
   * layer (project membership), not by the path sandbox.
   */
  extraRoots?: string[];
}

/**
 * Strict project-relative path resolution (enterprise file + future agent-loop).
 * Paths cannot escape the project root; leading "/" is project-relative.
 * Absolute paths under `extraRoots` (e.g. SKILLS_DIR) are also allowed,
 * with full read/write access.
 */
export function resolveStrictProjectPath(
  projectRoot: string,
  filePath: string,
  options: StrictProjectPathOptions = {},
): string {
  const realpathSync = options.realpathSync;
  const extraRoots = (options.extraRoots ?? []).map((r) => path.resolve(r));
  let normalizedPath = filePath;
  try {
    normalizedPath = decodeURIComponent(filePath);
  } catch {
    normalizedPath = filePath;
  }

  const rootNormalized = path.resolve(projectRoot);

  if (normalizedPath === '/') {
    return rootNormalized;
  }

  if (path.isAbsolute(normalizedPath)) {
    const resolved = path.resolve(normalizedPath);
    if (isSubPath(rootNormalized, resolved, realpathSync)) {
      return path.join(rootNormalized, resolved.slice(rootNormalized.length));
    }
    // Shared stores (e.g. SKILLS_DIR): full read/write access.
    for (const extraRoot of extraRoots) {
      if (isSubPath(extraRoot, resolved, realpathSync)) {
        return resolved;
      }
    }
  }

  const sanitized = normalizedPath.replace(/^\//, '');
  const resolved = path.resolve(rootNormalized, sanitized);
  if (!isSubPath(rootNormalized, resolved, realpathSync)) {
    throw new SandboxPathError(403, 'Path traversal detected: path is outside the project directory');
  }
  return resolved;
}

/** Normalized extra roots for the sandbox interface (absolute, resolved, deduped). */
function extraRootsOf(options?: StrictProjectPathOptions): string[] {
  const seen = new Set<string>();
  for (const r of options?.extraRoots ?? []) {
    if (typeof r === 'string' && path.isAbsolute(r)) seen.add(path.resolve(r));
  }
  return [...seen];
}

export function createEnterprisePathSandbox(projectRoot: string, options?: StrictProjectPathOptions): PathSandbox {
  const root = path.resolve(projectRoot);
  return {
    workspaceRoot: root,
    getProjectRoot: () => root,
    getShellCwd: () => root,
    // Enterprise's writable roots are exactly the configured extraRoots
    // (project confinement + shared stores like SKILLS_DIR).
    getExtraWritableRoots: () => extraRootsOf(options),
    resolvePath(requestPath: string, _callOptions?: ResolvePathOptions): string {
      // Enterprise semantics confine ALL paths to the project root plus the
      // configured extraRoots — every allowed location is read/write (writes
      // never fall back to the workspace, matching strict confinement).
      return resolveStrictProjectPath(root, requestPath, options);
    },
  };
}
