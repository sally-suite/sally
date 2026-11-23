import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import useChatState from 'chat-list/hook/useChatState';
import { parseProjectIdFromLocation } from 'chat-list/utils/chat-project-path';
import type { IProject } from 'chat-list/types/api/user';

/**
 * Enterprise URL→project sync. The enterprise build has no local/remote
 * project distinction, so URLs stay the legacy numeric form `/p/:id`
 * (docs links, shared deep links) — never the desk-scoped
 * `{backend}:{sourceId}:{id}` format.
 *
 * Deliberately gentler than the desk variant: when the id is not in the
 * loaded list yet, we silently wait instead of navigating away, so deep
 * links survive slow enterprise list loads.
 */
export default function useProjectUrlSync() {
    const location = useLocation();
    const { projects, currentProject, setCurrentProject } = useChatState();

    useEffect(() => {
        if (projects.length === 0) return;
        const id = parseProjectIdFromLocation();
        if (id === null) return; // `/` and root-level routes: nothing to sync

        const target = projects.find((p) => p.id === id);
        // List not ready or project gone — keep the current state, keep the URL.
        if (!target) return;

        if (!currentProject || (currentProject as IProject).id !== id) {
            setCurrentProject(target);
        }
    }, [location.pathname, projects, currentProject, setCurrentProject]);
}

/** Renderless component that runs the URL→project sync. */
export function ProjectUrlSync() {
    useProjectUrlSync();
    return null;
}
