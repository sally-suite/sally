import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import {
    addProjectSourcePlugin,
    findProjectSourcePlugin,
    loadProjectSourcePlugins,
    PROJECT_SOURCES_CHANGED_EVENT,
    ProjectSourceConflictError,
    removeProjectSourcePlugin,
    updateProjectSourcePlugin,
} from 'chat-list/project-sources/store';
import { loadPluginsForProject, savePluginsForProject } from 'chat-list/project-sources/persistence';
import { projectRefFromProject } from 'chat-list/project-sources/project-ref';
import { getProjectSourcePlugin } from 'chat-list/project-sources/registry';
import { CORE_FILES_TYPE_ID } from 'chat-list/project-sources/constants';
import type { ProjectSourceInstance } from 'chat-list/project-sources/types';

function isOptionalSourcePlugin(inst: ProjectSourceInstance): boolean {
    return inst.typeId !== CORE_FILES_TYPE_ID;
}

export interface ProjectSourcePluginsContextValue {
    projectRef: string | null;
    plugins: ProjectSourceInstance[];
    loading: boolean;
    refresh: () => Promise<void>;
    addPlugin: (typeId: string, options?: { config?: Record<string, unknown> }) => Promise<ProjectSourceInstance>;
    removePlugin: (instanceId: string) => Promise<void>;
    updatePlugin: (
        instanceId: string,
        patch: Parameters<typeof updateProjectSourcePlugin>[2],
    ) => Promise<ProjectSourceInstance | null>;
}

const ProjectSourcePluginsContext = createContext<ProjectSourcePluginsContextValue | null>(null);

function enabledPlugins(projectRef: string | null): ProjectSourceInstance[] {
    if (!projectRef) return [];
    return loadProjectSourcePlugins(projectRef).filter((p) => p.enabled && isOptionalSourcePlugin(p));
}

export function ProjectSourcePluginsProvider({ children }: { children: React.ReactNode }) {
    const currentProject = useProjectStore((s) => s.currentProject);
    const removeDataContextItemsBySourceInstanceId = useComposerStore((s) => s.removeDataContextItemsBySourceInstanceId);
    const projectRef = projectRefFromProject(currentProject || undefined);
    const projectScopeKey = useMemo(() => {
        if (!currentProject || typeof currentProject.id !== 'number') return '';
        return `${currentProject.backend || 'local'}:${currentProject.sourceId || ''}:${currentProject.id}`;
    }, [currentProject?.backend, currentProject?.id, currentProject?.sourceId]);

    const [plugins, setPlugins] = useState<ProjectSourceInstance[]>(() => enabledPlugins(projectRef));
    const [loading, setLoading] = useState(false);
    const projectRefRef = useRef(projectRef);
    projectRefRef.current = projectRef;
    const currentProjectRef = useRef(currentProject);
    currentProjectRef.current = currentProject;

    const syncFromLocalCache = useCallback(() => {
        setPlugins(enabledPlugins(projectRefRef.current));
    }, []);

    const refresh = useCallback(async () => {
        const ref = projectRefRef.current;
        if (!ref || !projectScopeKey) {
            setPlugins([]);
            return;
        }
        setLoading(true);
        try {
            const list = await loadPluginsForProject(ref, currentProjectRef.current || undefined);
            setPlugins(list.filter((p) => p.enabled && isOptionalSourcePlugin(p)));
        } finally {
            setLoading(false);
        }
    }, [projectScopeKey]);

    useEffect(() => {
        syncFromLocalCache();
        void refresh();
    }, [projectScopeKey, refresh, syncFromLocalCache]);

    useEffect(() => {
        const onSourcesChanged = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            const ref = projectRefRef.current;
            if (!ref || detail?.projectRef !== ref) return;
            syncFromLocalCache();
        };
        let projectChangeTimer: ReturnType<typeof setTimeout> | undefined;
        const onProjectChange = () => {
            if (projectChangeTimer) clearTimeout(projectChangeTimer);
            projectChangeTimer = setTimeout(() => { void refresh(); }, 80);
        };
        window.addEventListener(PROJECT_SOURCES_CHANGED_EVENT, onSourcesChanged);
        window.addEventListener('project_changed', onProjectChange);
        return () => {
            if (projectChangeTimer) clearTimeout(projectChangeTimer);
            window.removeEventListener(PROJECT_SOURCES_CHANGED_EVENT, onSourcesChanged);
            window.removeEventListener('project_changed', onProjectChange);
        };
    }, [refresh, syncFromLocalCache]);

    const addPlugin = useCallback(async (typeId: string, options?: { config?: Record<string, unknown> }) => {
        const ref = projectRefRef.current;
        if (!ref) throw new Error('No active project');
        const instance = addProjectSourcePlugin(ref, typeId, { config: options?.config });
        const all = loadProjectSourcePlugins(ref);
        await savePluginsForProject(ref, currentProjectRef.current || undefined, all);
        await refresh();
        return instance;
    }, [refresh]);

    const removePlugin = useCallback(async (instanceId: string) => {
        const ref = projectRefRef.current;
        if (!ref) return;
        const instance = findProjectSourcePlugin(ref, instanceId);
        const project = currentProjectRef.current;
        if (instance && project) {
            const plugin = getProjectSourcePlugin(instance.typeId);
            try {
                await plugin?.onUninstall?.({ project, instance });
            } catch (err) {
                console.warn('[project-sources] onUninstall failed', err);
            }
        }
        removeDataContextItemsBySourceInstanceId?.(instanceId);
        removeProjectSourcePlugin(ref, instanceId);
        const all = loadProjectSourcePlugins(ref);
        await savePluginsForProject(ref, currentProjectRef.current || undefined, all);
        await refresh();
    }, [refresh, removeDataContextItemsBySourceInstanceId]);

    const updatePlugin = useCallback(async (
        instanceId: string,
        patch: Parameters<typeof updateProjectSourcePlugin>[2],
    ) => {
        const ref = projectRefRef.current;
        if (!ref) return null;
        const updated = updateProjectSourcePlugin(ref, instanceId, patch);
        const all = loadProjectSourcePlugins(ref);
        await savePluginsForProject(ref, currentProjectRef.current || undefined, all);
        await refresh();
        return updated;
    }, [refresh]);

    const value = useMemo((): ProjectSourcePluginsContextValue => ({
        projectRef,
        plugins,
        loading,
        refresh,
        addPlugin,
        removePlugin,
        updatePlugin,
    }), [projectRef, plugins, loading, refresh, addPlugin, removePlugin, updatePlugin]);

    return (
        <ProjectSourcePluginsContext.Provider value={value}>
            {children}
        </ProjectSourcePluginsContext.Provider>
    );
}

export function useProjectSourcePluginsContext(): ProjectSourcePluginsContextValue {
    const ctx = useContext(ProjectSourcePluginsContext);
    if (!ctx) {
        throw new Error('useProjectSourcePluginsContext requires ProjectSourcePluginsProvider');
    }
    return ctx;
}