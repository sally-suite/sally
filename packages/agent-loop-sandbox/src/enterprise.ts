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
}

/**
 * Strict project-relative path resolution (enterprise file + future agent-loop).
 * Paths cannot escape the project root; leading "/" is project-relative.
 */
export function resolveStrictProjectPath(
  projectRoot: string,
  filePath: string,
  options: StrictProjectPathOptions = {},
): string {
  const realpathSync = options.realpathSync;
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
  }

  const sanitized = normalizedPath.replace(/^\//, '');
  const resolved = path.resolve(rootNormalized, sanitized);
  if (!isSubPath(rootNormalized, resolved, realpathSync)) {
    throw new SandboxPathError(403, 'Path traversal detected: path is outside the project directory');
  }
  return resolved;
}

export function createEnterprisePathSandbox(projectRoot: string, options?: StrictProjectPathOptions): PathSandbox {
  const root = path.resolve(projectRoot);
  return {
    workspaceRoot: root,
    getProjectRoot: () => root,
    getShellCwd: () => root,
    resolvePath(requestPath: string, _options?: ResolvePathOptions): string {
      // Enterprise semantics already confine ALL paths (read & write) to the
      // project root — no workspace fallback, no existence gating.
      return resolveStrictProjectPath(root, requestPath, options);
    },
  };
}
