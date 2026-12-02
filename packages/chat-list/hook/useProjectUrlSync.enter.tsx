import { useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import useChatState from 'chat-list/hook/useChatState';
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
 * 桌面项目（「我的电脑」）是例外：它不进主项目列表，URL token 为
 * `desktop:<deviceId>:<id>`（docs 14.2 A#6）。这里以 URL 作为桌面项目的最终
 * 事实源——刷新/深链时 localStorage 未必可信（被清空或与 URL 不一致），若只靠
 * localStorage 恢复会落到错误的云端默认项目，导致执行面 scope 不还原。
 */
export default function useProjectUrlSync() {
    const location = useLocation();
    const navigate = useNavigate();
    const { projects, currentProject, setCurrentProject } = useChatState();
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
        // 桌面 token 优先：URL 命中 desktop:<deviceId>:<id> 时直接还原执行面，
        // 不依赖云端主列表是否就绪（桌面项目本就不在列表里）。
        if (ref?.backend === 'desktop') {
            // 已指向同一电脑项目则跳过，避免 setCurrentProject 反复触发回流。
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
        // 云端数字 id 同步：桌面项目激活期间不参与，避免把刚按 URL 还原的桌面
        // 项目覆盖回 URL 里残留的云端数字 id。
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