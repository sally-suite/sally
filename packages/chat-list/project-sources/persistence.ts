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

/** Load/save optional project sources via API (desk local filesystem or enterprise DB). */
function usesProjectContentSourcesApi(project: IProject | null | undefined): boolean {
    if (!project || typeof project.id !== 'number' || project.id < 0) {
        return false;
    }
    if (isDeskLocalProject(project)) {
        return true;
    }
    if ((project.backend || 'local') === 'remote') {
        return true;
    }
    if (typeof window !== 'undefined' && !(window as { electronAPI?: unknown }).electronAPI) {
        return true;
    }
    return false;
}

function apiLoadKey(project: IProject): string {
    return `${project.backend || 'local'}:${project.sourceId || ''}:${project.id}`;
}

const inflightApiLoads = new Map<string, Promise<ProjectSourceInstance[]>>();

export async function loadPluginsForProject(
    projectRef: string,
    project: IProject | null | undefined,
): Promise<ProjectSourceInstance[]> {
    if (!usesProjectContentSourcesApi(project) || typeof project?.id !== 'number') {
        return loadLocal(projectRef);
    }

    const key = apiLoadKey(project);
    const existing = inflightApiLoads.get(key);
    if (existing) {
        return existing;
    }

    const task = (async () => {
        try {
            const res = await api.getProjectContentSources({ project_id: project.id }) as { plugins?: ProjectSourceInstance[] };
            const plugins = res?.plugins;
            if (Array.isArray(plugins)) {
                persistProjectSourcePlugins(projectRef, plugins, { notify: false });
                return plugins;
            }
        } catch (err) {
            console.warn('[project-sources] API load failed, using local cache', err);
        }
        return loadLocal(projectRef);
    })().finally(() => {
        inflightApiLoads.delete(key);
    });

    inflightApiLoads.set(key, task);
    return task;
}

export async function savePluginsForProject(
    projectRef: string,
    project: IProject | null | undefined,
    plugins: ProjectSourceInstance[],
): Promise<void> {
    persistProjectSourcePlugins(projectRef, plugins);
    if (usesProjectContentSourcesApi(project) && typeof project?.id === 'number') {
        try {
            await api.setProjectContentSources({ project_id: project.id, plugins });
        } catch (err) {
            console.warn('[project-sources] API save failed', err);
        }
    }
}