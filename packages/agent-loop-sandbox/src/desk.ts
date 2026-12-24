import path from 'path';
import type { PathSandbox, ResolvePathOptions } from './types';

function isWithinRoot(resolved: string, root: string): boolean {
  // Windows filesystems are case-insensitive: fold both sides so "D:\Work"
  // and "d:\work" spellings of one root behave identically at the boundary.
  const a = process.platform === 'win32' ? resolved.toLowerCase() : resolved;
  const b = process.platform === 'win32' ? root.toLowerCase() : root;
  return a === b || a.startsWith(b + path.sep);
}

export interface DeskPathSandboxOptions {
  workspaceRoot: string;
  projectRoot: string | null;
  /** Extra writable roots (desk: user-configured ~/.Sally/config.json agent.extraWritableDirs). */
  extraWritableRoots?: string[];
  /** Used to prefer project-relative paths when the file exists in the project. */
  existsSync?: (absolutePath: string) => boolean;
}

/**
 * Desktop agent-loop path semantics: relative paths prefer the run's project
 * directory when set and the path exists there; otherwise ~/.Sally workspace.
 * WRITE FENCE: write-class resolutions (relative or absolute) must land within
 * the workspace root, the run's project directory, or a user-configured extra
 * writable root — the union of the three. Reads stay unrestricted (single-user
 * desktop threat model; the kernel ACL backend does not fence reads either —
 * enforcement is honest). Absolute read paths are resolved on the real
 * filesystem (legacy desk behavior).
 */
export function createDeskPathSandbox(opts: DeskPathSandboxOptions): PathSandbox {
  const { workspaceRoot, projectRoot, existsSync = () => false } = opts;
  const project = projectRoot && path.isAbsolute(projectRoot) ? path.resolve(projectRoot) : null;
  const extras = (opts.extraWritableRoots ?? [])
    .filter((r) => typeof r === 'string' && path.isAbsolute(r))
    .map((r) => path.resolve(r));
  const isWritableRoot = (resolved: string): boolean =>
    isWithinRoot(resolved, path.resolve(workspaceRoot)) ||
    (project !== null && isWithinRoot(resolved, project)) ||
    extras.some((root) => isWithinRoot(resolved, root));

  return {
    workspaceRoot,
    getProjectRoot: () => project,
    getShellCwd: () => project ?? workspaceRoot,
    getExtraWritableRoots: () => extras,
    resolvePath(requestPath: string, options?: ResolvePathOptions): string {
      if (path.isAbsolute(requestPath)) {
        const resolved = path.resolve(requestPath);
        if (options?.write && !isWritableRoot(resolved)) {
          throw new Error(
            `Path "${requestPath}" escapes the writable boundary (workspace or project directory)`,
          );
        }
        return resolved;
      }
      const sanitized = String(requestPath || '');
      if (project) {
        // Write semantics: always land in the project directory — the target
        // often does not exist yet (create-new-file), so no existsSync gate.
        if (options?.write) {
          const projectPath = path.resolve(project, sanitized);
          if (!isWithinRoot(projectPath, project)) {
            throw new Error(`Path "${requestPath}" escapes the project directory`);
          }
          return projectPath;
        }
        const projectPath = path.resolve(project, sanitized);
        if (isWithinRoot(projectPath, project) && existsSync(projectPath)) {
          return projectPath;
        }
      }
      const workspacePath = path.resolve(workspaceRoot, sanitized);
      if (options?.write && !isWithinRoot(workspacePath, path.resolve(workspaceRoot))) {
        throw new Error(`Path "${requestPath}" escapes the workspace root`);
      }
      return workspacePath;
    },
  };
}
