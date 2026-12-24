import { CHAT_HISTORY_SOURCE_INSTANCE_ID, CHAT_HISTORY_TYPE_ID } from './constants';
import type { ProjectSourceInstance } from './types';

const STORAGE_PREFIX = 'sally_project_sources_v1:';

export const PROJECT_SOURCES_CHANGED_EVENT = 'project_sources_changed';

function storageKey(projectRef: string): string {
    return `${STORAGE_PREFIX}${projectRef}`;
}

function newInstance(typeId: string, order: number): ProjectSourceInstance {
    const now = new Date().toISOString();
    return {
        id: typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `src_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
        typeId,
        enabled: true,
        order,
        config: {},
        createdAt: now,
        updatedAt: now,
    };
}

export function loadProjectSourcePlugins(projectRef: string): ProjectSourceInstance[] {
    if (typeof window === 'undefined') return [];
    try {
        const raw = localStorage.getItem(storageKey(projectRef));
        if (!raw) return [];
        const parsed = JSON.parse(raw) as ProjectSourceInstance[];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function pluginsSnapshotEqual(a: ProjectSourceInstance[], b: ProjectSourceInstance[]): boolean {
    if (a.length !== b.length) return false;
    try {
        return JSON.stringify(a) === JSON.stringify(b);
    } catch {
        return false;
    }
}

export function persistProjectSourcePlugins(
    projectRef: string,
    plugins: ProjectSourceInstance[],
    options?: { notify?: boolean },
): void {
    if (typeof window === 'undefined') return;
    const prev = loadProjectSourcePlugins(projectRef);
    if (pluginsSnapshotEqual(prev, plugins)) {
        return;
    }
    localStorage.setItem(storageKey(projectRef), JSON.stringify(plugins));
    if (options?.notify !== false) {
        window.dispatchEvent(new CustomEvent(PROJECT_SOURCES_CHANGED_EVENT, { detail: { projectRef } }));
    }
}

function persist(projectRef: string, plugins: ProjectSourceInstance[]): void {
    persistProjectSourcePlugins(projectRef, plugins);
}

export class ProjectSourceConflictError extends Error {
    constructor(typeId: string) {
        super(`Project already has source type: ${typeId}`);
        this.name = 'ProjectSourceConflictError';
    }
}

export function addProjectSourcePlugin(
    projectRef: string,
    typeId: string,
    options?: { title?: string; config?: Record<string, unknown> },
): ProjectSourceInstance {
    const list = loadProjectSourcePlugins(projectRef);
    if (list.some((p) => p.typeId === typeId)) {
        throw new ProjectSourceConflictError(typeId);
    }
    const created = newInstance(typeId, list.length);
    if (options?.title) created.title = options.title;
    if (options?.config) created.config = options.config;
    persist(projectRef, [...list, created]);
    return created;
}

export function removeProjectSourcePlugin(projectRef: string, instanceId: string): void {
    const list = loadProjectSourcePlugins(projectRef).filter((p) => p.id !== instanceId);
    persist(projectRef, list);
}

export function updateProjectSourcePlugin(
    projectRef: string,
    instanceId: string,
    patch: Partial<Pick<ProjectSourceInstance, 'title' | 'enabled' | 'order' | 'config'>>,
): ProjectSourceInstance | null {
    const list = loadProjectSourcePlugins(projectRef);
    const idx = list.findIndex((p) => p.id === instanceId);
    if (idx === -1) return null;
    const updated: ProjectSourceInstance = {
        ...list[idx],
        ...patch,
        updatedAt: new Date().toISOString(),
    };
    const next = [...list];
    next[idx] = updated;
    persist(projectRef, next);
    return updated;
}

/** Synthetic instance for the built-in chat history source (no persistence). */
const CHAT_HISTORY_BUILTIN_INSTANCE: ProjectSourceInstance = {
    id: CHAT_HISTORY_SOURCE_INSTANCE_ID,
    typeId: CHAT_HISTORY_TYPE_ID,
    enabled: true,
    order: -1,
    config: {},
    createdAt: '',
    updatedAt: '',
};

export function findProjectSourcePlugin(
    projectRef: string,
    instanceId: string,
): ProjectSourceInstance | undefined {
    if (instanceId === CHAT_HISTORY_SOURCE_INSTANCE_ID) {
        return CHAT_HISTORY_BUILTIN_INSTANCE;
    }
    return loadProjectSourcePlugins(projectRef).find((p) => p.id === instanceId);
}

export function hasProjectSourceType(projectRef: string, typeId: string): boolean {
    return loadProjectSourcePlugins(projectRef).some((p) => p.typeId === typeId && p.enabled);
}