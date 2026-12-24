import { useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import {
    DEFAULT_CHAT_PROJECT_ID,
    decodeProjectRef,
    projectRefMatches,
    type ProjectRef,
} from 'chat-list/utils/chat-project-path';
import type { IProject } from 'chat-list/types/api/user';

/**
 * Keeps the chat project context in sync with the URL.
 *
 * The URL is the single source of truth: `/p/{backend}:{sourceId}:{id}` pins
 * the active project; `/` means the default local project. `loadProjects` only
 * fetches the list — it never writes `currentProject` — so there is no race
 * between list loading and the user's project choice.
 *
 * Mount this inside the chat layout (above the routed pages) but inside
 * ChatProvider so it can read `projects` / `setCurrentProject`.
 */
export default function useProjectUrlSync() {
    const location = useLocation();
    const navigate = useNavigate();
    const projects = useProjectStore((s) => s.projects);
    const currentProject = useProjectStore((s) => s.currentProject);
    // URL 同步切换项目须走 chatActions 包装版（写 localStorage.current_project + applyProjectBackendScope）
    const setCurrentProject = chatActions.setCurrentProject;

    // `/p/:ref` or `/`
    const ref: ProjectRef | null = useMemo(() => {
        const m = location.pathname.match(/^\/p\/([^/]+)/);
        if (!m) return null;
        return decodeProjectRef(m[1]);
    }, [location.pathname]);

    useEffect(() => {
        if (projects.length === 0) return; // wait for the list to load

        let target: IProject | undefined;
        if (ref) {
            target = projects.find((p) => projectRefMatches(ref, p));
            if (!target) {
                // Stale/invalid project ref — go back to the default local project.
                navigate('/', { replace: true });
                return;
            }
        } else {
            // `/` → default local project. If it is not in the list yet, leave
            // the state untouched instead of picking an arbitrary project.
            target = projects.find(
                (p) => (p.backend || 'local') === 'local' && p.id === DEFAULT_CHAT_PROJECT_ID,
            );
            if (!target) return;
        }

        // Only call setCurrentProject when it actually changes, to avoid
        // feedback loops (setCurrentProject → applyProjectBackendScope → re-render).
        if (!currentProject || !projectRefMatches(target, currentProject)) {
            setCurrentProject(target);
        }
    }, [location.pathname, projects, currentProject, setCurrentProject, ref, navigate]);
}

/** Renderless component that runs the URL→project sync. */
export function ProjectUrlSync() {
    useProjectUrlSync();
    return null;
}
