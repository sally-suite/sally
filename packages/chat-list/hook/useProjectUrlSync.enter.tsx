import { useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import {
    applyProjectRelayScope,
    isRelayDevicePaired,
} from 'chat-list/service/relay-scope';
import {
    DEFAULT_CHAT_PROJECT_ID,
    chatHomePath,
    isChatHomePath,
    parseProjectIdFromPathname,
    parseProjectRefFromPathname,
    projectRefMatches,
} from 'chat-list/utils/chat-project-path';
import type { IProject } from 'chat-list/types/api/user';

/**
 * Enterprise URL→project sync. The enterprise build has no local/remote
 * project distinction, so cloud URLs stay the legacy numeric form `/p/:id`
 * (docs links, shared deep links).
 *
 * Uses React Router `location.pathname` (hash router, memory router, or
 * browser router) — never `window.location.hash`.
 *
 * Desktop projects ("My computer") are an exception: they are not in the main list.
 * URL token is `desktop:<deviceId>:<id>` (docs 14.2 A#6). The URL is the source
 * of truth for desktop projects — on refresh/deep link localStorage may be wrong,
 * and restoring only from localStorage can pick the wrong cloud default and break
 * relay execution scope.
 */
export default function useProjectUrlSync() {
    const location = useLocation();
    const navigate = useNavigate();
    const projects = useProjectStore((s) => s.projects);
    const currentProject = useProjectStore((s) => s.currentProject);
    // URL 同步切换项目须走 chatActions 包装版（写 localStorage.current_project + applyProjectRelayScope）
    const setCurrentProject = chatActions.setCurrentProject;
    const restoredSavedProject = useRef(false);

    const ref = useMemo(
        () => parseProjectRefFromPathname(location.pathname),
        [location.pathname],
    );

    // Plain `/` with a saved cloud project: promote to `/p/:id` so URL stays the source of truth.
    useEffect(() => {
        if (restoredSavedProject.current || projects.length === 0) return;
        if (location.pathname !== '/') return;
        restoredSavedProject.current = true;
        try {
            const raw = localStorage.getItem('current_project');
            if (!raw) return;
            const saved = JSON.parse(raw) as IProject;
            if (saved.backend === 'desktop') return;
            if (typeof saved.id === 'number' && saved.id !== DEFAULT_CHAT_PROJECT_ID) {
                const match = projects.find((p) => p.id === saved.id);
                if (match) {
                    navigate(chatHomePath(saved.id), { replace: true });
                }
            }
        } catch {
            /* ignore */
        }
    }, [projects, location.pathname, navigate]);

    useEffect(() => {
        // Desktop token first: restore execution scope from desktop:<deviceId>:<id>
        // without waiting for the cloud project list (desktop projects are not listed).
        if (ref?.backend === 'desktop') {
            // Skip when already on the same desktop project to avoid setCurrentProject feedback loops.
            if (currentProject && projectRefMatches(ref, currentProject)) return;
            let cancelled = false;
            void (async () => {
                const paired = await isRelayDevicePaired(ref.deviceId);
                if (cancelled) return;
                if (paired === false) {
                    localStorage.removeItem('current_project');
                    applyProjectRelayScope(null);
                    return;
                }
                const restored = {
                    id: ref.id,
                    backend: 'desktop',
                    deviceId: ref.deviceId,
                    storage: 'local',
                    email: '',
                    name: '',
                    path: '',
                    isDefault: ref.id === DEFAULT_CHAT_PROJECT_ID,
                } as IProject;
                setCurrentProject(restored);
            })();
            return () => {
                cancelled = true;
            };
        }

        if (projects.length === 0) return;
        // Cloud numeric id sync: skip while a desktop project is active so we do not overwrite
        // a URL-restored desktop project with a stale cloud id from the URL.
        if ((currentProject as IProject | null)?.backend === 'desktop') return;

        const id = parseProjectIdFromPathname(location.pathname);
        if (id === null) {
            // `/` — default host cloud project; other routes (agents, editors) untouched.
            if (!isChatHomePath(location.pathname)) return;
            const target = projects.find(
                (p) => p.id === DEFAULT_CHAT_PROJECT_ID && p.backend !== 'desktop',
            );
            if (!target) return;
            if (!currentProject || (currentProject as IProject).id !== target.id
                || currentProject.backend === 'desktop') {
                setCurrentProject(target);
            }
            return;
        }

        const target = projects.find((p) => p.id === id);
        // List not ready or project gone — keep the current state, keep the URL.
        if (!target) return;

        if (!currentProject || (currentProject as IProject).id !== id) {
            setCurrentProject(target);
        }
    }, [location.pathname, projects, currentProject, setCurrentProject, ref]);
}

/** Renderless component that runs the URL→project sync. */
export function ProjectUrlSync() {
    useProjectUrlSync();
    return null;
}