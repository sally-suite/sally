import { useEffect, useRef } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import useChatState from 'chat-list/hook/useChatState';
import api from '@api/index';
import {
    chatHomePath,
    DEFAULT_CHAT_AGENT,
    DEFAULT_CHAT_PROJECT_ID,
    isChatHomePath,
    resolveChatProjectIdFromLocation,
} from 'chat-list/utils/chat-project-path.enter';

/**
 * Keeps chat home URLs in sync with currentProject (`/` or `/p/:id`).
 * Mount only under chat routes (inside RouterProvider).
 */
export default function useProjectUrlSync() {
    const { projectId: projectIdParam } = useParams<{ projectId?: string }>();
    const location = useLocation();
    const navigate = useNavigate();
    const { currentProject, projects, projectsLoading, setCurrentProject } = useChatState();
    const applyingUrl = useRef(false);

    // On chat home routes, project id comes from `/p/:id` or default 0 for `/`.
    const urlProjectId = isChatHomePath(location.pathname)
        ? resolveChatProjectIdFromLocation()
        : projectIdParam !== undefined && projectIdParam !== ''
            ? Number(projectIdParam)
            : DEFAULT_CHAT_PROJECT_ID;

    // Hide default agent in URL: `/sally` → `/` or `/p/:id`
    useEffect(() => {
        const path = location.pathname.replace(/\/+$/, '') || '/';
        if (path !== `/${DEFAULT_CHAT_AGENT}`) return;
        const home = chatHomePath(currentProject?.id ?? DEFAULT_CHAT_PROJECT_ID);
        navigate(home, { replace: true });
    }, [location.pathname, currentProject?.id, navigate]);

    // URL → state (back/forward, external link)
    useEffect(() => {
        if (!isChatHomePath(location.pathname)) return;
        if (projectsLoading || !projects?.length || !setCurrentProject) return;
        if (!Number.isFinite(urlProjectId) || urlProjectId < 0) return;

        const match = projects.find((p) => p.id === urlProjectId);
        if (!match) {
            navigate(chatHomePath(DEFAULT_CHAT_PROJECT_ID), { replace: true });
            return;
        }
        if (currentProject?.id === match.id) {
            applyingUrl.current = false;
            return;
        }

        applyingUrl.current = true;
        void (async () => {
            let resolved = match;
            if (match.id === DEFAULT_CHAT_PROJECT_ID && !match.path) {
                try {
                    const res = await api.fileProjectPath({ projectId: 0 });
                    resolved = { ...match, path: res?.path ?? '' };
                } catch {
                    resolved = match;
                }
            }
            setCurrentProject(resolved);
            window.dispatchEvent(new CustomEvent('project_changed', { detail: resolved }));
        })();
    }, [
        urlProjectId,
        location.pathname,
        projects,
        projectsLoading,
        setCurrentProject,
        currentProject?.id,
        navigate,
    ]);

    // Release URL→state guard once React state matches the hash URL.
    useEffect(() => {
        if (!isChatHomePath(location.pathname)) {
            applyingUrl.current = false;
            return;
        }
        if (currentProject?.id === urlProjectId) {
            applyingUrl.current = false;
        }
    }, [currentProject?.id, urlProjectId, location.pathname]);

    // state → URL when user picks a project in the sidebar (URL is source of truth on load)
    useEffect(() => {
        if (applyingUrl.current) return;
        if (!isChatHomePath(location.pathname)) return;
        if (currentProject == null) return;
        if (projectsLoading) return;

        const target = chatHomePath(currentProject.id);
        const path = location.pathname.replace(/\/+$/, '') || '/';
        if (path === target) return;
        navigate(target, { replace: true });
    }, [currentProject?.id, location.pathname, navigate, projectsLoading]);
}

export function ProjectUrlSync() {
    useProjectUrlSync();
    return null;
}
