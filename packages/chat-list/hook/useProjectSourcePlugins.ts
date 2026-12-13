import { useCallback, useEffect, useState } from 'react';
import useChatState from 'chat-list/hook/useChatState';
import {
    addProjectSourcePlugin,
    loadProjectSourcePlugins,
    PROJECT_SOURCES_CHANGED_EVENT,
    removeProjectSourcePlugin,
    updateProjectSourcePlugin,
} from 'chat-list/project-sources/store';
import { projectRefFromProject } from 'chat-list/project-sources/project-ref';
import type { ProjectSourceInstance } from 'chat-list/project-sources/types';

export default function useProjectSourcePlugins() {
    const { currentProject } = useChatState();
    const projectRef = projectRefFromProject(currentProject || undefined);
    const [plugins, setPlugins] = useState<ProjectSourceInstance[]>([]);
    const [loading, setLoading] = useState(false);

    const refresh = useCallback(() => {
        if (!projectRef) {
            setPlugins([]);
            return;
        }
        setLoading(true);
        try {
            setPlugins(loadProjectSourcePlugins(projectRef).filter((p) => p.enabled));
        } finally {
            setLoading(false);
        }
    }, [projectRef]);

    useEffect(() => {
        refresh();
    }, [refresh]);

    useEffect(() => {
        const handler = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            if (!projectRef || detail?.projectRef === projectRef) refresh();
        };
        window.addEventListener(PROJECT_SOURCES_CHANGED_EVENT, handler);
        window.addEventListener('project_changed', refresh);
        return () => {
            window.removeEventListener(PROJECT_SOURCES_CHANGED_EVENT, handler);
            window.removeEventListener('project_changed', refresh);
        };
    }, [projectRef, refresh]);

    const addPlugin = useCallback(async (typeId: string) => {
        if (!projectRef) throw new Error('No active project');
        const instance = addProjectSourcePlugin(projectRef, typeId);
        refresh();
        return instance;
    }, [projectRef, refresh]);

    const removePlugin = useCallback(async (instanceId: string) => {
        if (!projectRef) return;
        removeProjectSourcePlugin(projectRef, instanceId);
        refresh();
    }, [projectRef, refresh]);

    const updatePlugin = useCallback(async (
        instanceId: string,
        patch: Parameters<typeof updateProjectSourcePlugin>[2],
    ) => {
        if (!projectRef) return null;
        const updated = updateProjectSourcePlugin(projectRef, instanceId, patch);
        refresh();
        return updated;
    }, [projectRef, refresh]);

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