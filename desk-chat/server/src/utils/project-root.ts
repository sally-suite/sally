/**
 * Project root resolution shared by /api/file/* routes and the agent-loop
 * file tools. Resolves a projectId to an absolute directory, checking
 * project ownership against the authenticated user's email — the same
 * trust chain as the file routes.
 * @module utils/project-root
 */

import path from 'path';
import os from 'os';
import Project from '../models/projects';
import { resolveDefaultProjectRoot } from './default-project-config';

export const DEFAULT_PROJECT_ID = 0;

/**
 * Resolve the project root directory for a given project.
 *
 * - For the default project (id === 0), returns `~/.Sally/data/` (or the
 *   configured default-project path) without querying the database.
 * - For real projects (id > 0), looks up the project in the database and
 *   returns its configured path.
 *
 * @throws Error when the project does not exist or has no local path.
 */
export async function resolveProjectRoot(projectId: number, email: string): Promise<string> {
  if (projectId === DEFAULT_PROJECT_ID) {
    return await resolveDefaultProjectRoot();
  }

  const project = await Project.findOne({ where: { id: projectId, email } });
  if (!project) {
    const err: any = new Error('Project not found');
    err.statusCode = 404;
    throw err;
  }
  if (!project.path) {
    const err: any = new Error('Project has no local storage path configured');
    err.statusCode = 400;
    throw err;
  }
  return project.path;
}

export const DEFAULT_PROJECT_ROOT = path.join(os.homedir(), '.Sally', 'data');