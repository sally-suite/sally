import api from '@api/index';
import type { IProject } from 'chat-list/types/api/user';
import type { ProjectSourceInstance } from './types';
import {
  loadProjectSourcePlugins as loadLocal,
  persistProjectSourcePlugins,
} from './store';

function isDeskLocalProject(project: IProject | null | undefined): boolean {
    if (!project) return false;
    if ((project.backend || 'local') === 'remote') return false;
    return typeof window !== 'undefined' && !!(window as { electronAPI?: unknown }).electronAPI;
}

export async function loadPluginsForProject(
    projectRef: string,
    project: IProject | null | undefined,
): Promise<ProjectSourceInstance[]> {
    if (isDeskLocalProject(project) && typeof project?.id === 'number') {
        try {
            const res = await api.getProjectContentSources({ project_id: project.id }) as { plugins?: ProjectSourceInstance[] };
            const plugins = res?.plugins;
            if (Array.isArray(plugins)) {
                persistProjectSourcePlugins(projectRef, plugins);
                return plugins;
            }
        } catch (err) {
            console.warn('[project-sources] desk API load failed, using local cache', err);
        }
    }
    return loadLocal(projectRef);
}

export async function savePluginsForProject(
    projectRef: string,
    project: IProject | null | undefined,
    plugins: ProjectSourceInstance[],
): Promise<void> {
    persistProjectSourcePlugins(projectRef, plugins);
    if (isDeskLocalProject(project) && typeof project?.id === 'number') {
        try {
            await api.setProjectContentSources({ project_id: project.id, plugins });
        } catch (err) {
            console.warn('[project-sources] desk API save failed', err);
        }
    }
}