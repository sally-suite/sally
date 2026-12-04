import path from 'path';
import type { PathSandbox, ResolvePathOptions } from './types';

function isWithinRoot(resolved: string, root: string): boolean {
  return resolved === root || resolved.startsWith(root + path.sep);
}

export interface DeskPathSandboxOptions {
  workspaceRoot: string;
  projectRoot: string | null;
  /** Used to prefer project-relative paths when the file exists in the project. */
  existsSync?: (absolutePath: string) => boolean;
}

/**
 * Desktop agent-loop path semantics: relative paths prefer the run's project
 * directory when set and the path exists there; otherwise ~/.Sally workspace.
 * Absolute paths are resolved on the real filesystem (legacy desk behavior).
 */
export function createDeskPathSandbox(opts: DeskPathSandboxOptions): PathSandbox {
  const { workspaceRoot, projectRoot, existsSync = () => false } = opts;
  const project = projectRoot && path.isAbsolute(projectRoot) ? path.resolve(projectRoot) : null;

  return {
    workspaceRoot,
    getProjectRoot: () => project,
    getShellCwd: () => project ?? workspaceRoot,
    resolvePath(requestPath: string, options?: ResolvePathOptions): string {
      if (path.isAbsolute(requestPath)) {
        return path.resolve(requestPath);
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
      return path.resolve(workspaceRoot, sanitized);
    },
  };
}
