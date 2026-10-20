import path from 'path';
import type { PathSandbox } from './types';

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
    resolvePath(requestPath: string): string {
      if (path.isAbsolute(requestPath)) {
        return path.resolve(requestPath);
      }
      const sanitized = String(requestPath || '');
      if (project) {
        const projectPath = path.resolve(project, sanitized);
        if (isWithinRoot(projectPath, project) && existsSync(projectPath)) {
          return projectPath;
        }
      }
      return path.resolve(workspaceRoot, sanitized);
    },
  };
}
