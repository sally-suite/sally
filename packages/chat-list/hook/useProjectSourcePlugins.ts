import { useCallback, useEffect, useState } from 'react';
import useChatState from 'chat-list/hook/useChatState';
import {
    addProjectSourcePlugin,
    loadProjectSourcePlugins,
    PROJECT_SOURCES_CHANGED_EVENT,
    ProjectSourceConflictError,
    removeProjectSourcePlugin,
    updateProjectSourcePlugin,
} from 'chat-list/project-sources/store';
import { loadPluginsForProject, savePluginsForProject } from 'chat-list/project-sources/persistence';
import { projectRefFromProject } from 'chat-list/project-sources/project-ref';
import type { ProjectSourceInstance } from 'chat-list/project-sources/types';

export default function useProjectSourcePlugins() {
    const { currentProject } = useChatState();
    const projectRef = projectRefFromProject(currentProject || undefined);
    const [plugins, setPlugins] = useState<ProjectSourceInstance[]>([]);
    const [loading, setLoading] = useState(false);

    const refresh = useCallback(async () => {
        if (!projectRef) {
            setPlugins([]);
            return;
        }
        setLoading(true);
        try {
            const list = await loadPluginsForProject(projectRef, currentProject || undefined);
            setPlugins(list.filter((p) => p.enabled));
        } finally {
            setLoading(false);
        }
    }, [projectRef, currentProject]);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    useEffect(() => {
        const handler = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            if (!projectRef || detail?.projectRef === projectRef) void refresh();
        };
        const onProjectChange = () => { void refresh(); };
        window.addEventListener(PROJECT_SOURCES_CHANGED_EVENT, handler);
        window.addEventListener('project_changed', onProjectChange);
        return () => {
            window.removeEventListener(PROJECT_SOURCES_CHANGED_EVENT, handler);
            window.removeEventListener('project_changed', onProjectChange);
        };
    }, [projectRef, refresh]);

    const addPlugin = useCallback(async (typeId: string) => {
        if (!projectRef) throw new Error('No active project');
        try {
            const instance = addProjectSourcePlugin(projectRef, typeId);
            const all = loadProjectSourcePlugins(projectRef);
            await savePluginsForProject(projectRef, currentProject || undefined, all);
            await refresh();
            return instance;
        } catch (err) {
            if (err instanceof ProjectSourceConflictError) {
                throw err;
            }
            throw err;
        }
    }, [projectRef, currentProject, refresh]);

    const removePlugin = useCallback(async (instanceId: string) => {
        if (!projectRef) return;
        removeProjectSourcePlugin(projectRef, instanceId);
        const all = loadProjectSourcePlugins(projectRef);
        await savePluginsForProject(projectRef, currentProject || undefined, all);
        await refresh();
    }, [projectRef, currentProject, refresh]);

    const updatePlugin = useCallback(async (
        instanceId: string,
        patch: Parameters<typeof updateProjectSourcePlugin>[2],
    ) => {
        if (!projectRef) return null;
        const updated = updateProjectSourcePlugin(projectRef, instanceId, patch);
        const all = loadProjectSourcePlugins(projectRef);
        await savePluginsForProject(projectRef, currentProject || undefined, all);
        await refresh();
        return updated;
    }, [projectRef, currentProject, refresh]);

    return {
        projectRef,
        plugins,
        loading,
        refresh,
        addPlugin,
        removePlugin,
        updatePlugin,
    };
}