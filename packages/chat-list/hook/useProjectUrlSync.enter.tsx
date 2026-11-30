import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import useChatState from 'chat-list/hook/useChatState';
import {
    applyProjectRelayScope,
    isRelayDevicePaired,
} from 'chat-list/service/relay-scope';
import {
    DEFAULT_CHAT_PROJECT_ID,
    parseProjectIdFromLocation,
    parseProjectRefFromLocation,
    projectRefMatches,
} from 'chat-list/utils/chat-project-path';
import type { IProject } from 'chat-list/types/api/user';

/**
 * Enterprise URL→project sync. The enterprise build has no local/remote
 * project distinction, so cloud URLs stay the legacy numeric form `/p/:id`
 * (docs links, shared deep links).
 *
 * 桌面项目（「我的电脑」）是例外：它不进主项目列表，URL token 为
 * `desktop:<deviceId>:<id>`（docs 14.2 A#6）。这里以 URL 作为桌面项目的最终
 * 事实源——刷新/深链时 localStorage 未必可信（被清空或与 URL 不一致），若只靠
 * localStorage 恢复会落到错误的云端默认项目，导致执行面 scope 不还原。
 *
 * Deliberately gentler than the desk variant for cloud ids: when the id is
 * not in the loaded list yet, we silently wait instead of navigating away,
 * so deep links survive slow enterprise list loads.
 */
export default function useProjectUrlSync() {
    const location = useLocation();
    const { projects, currentProject, setCurrentProject } = useChatState();

    useEffect(() => {
        // 桌面 token 优先：URL 命中 desktop:<deviceId>:<id> 时直接还原执行面，
        // 不依赖云端主列表是否就绪（桌面项目本就不在列表里）。
        const ref = parseProjectRefFromLocation();
        if (ref?.backend === 'desktop') {
            // 已指向同一电脑项目则跳过，避免 setCurrentProject 反复触发回流。
            if (currentProject && projectRefMatches(ref, currentProject)) return;
            let cancelled = false;
            void (async () => {
                // 深链（`/p/desktop:<deviceId>:<id>` 留在地址栏/分享链接里）不能无条件
                // 还原：这台电脑可能从没跟当前账号配对过（换账号残留、链接来自别人），
                // 还原了只会一直报错。以设备列表为准；列表里没有这一行才清除，
                // 请求失败（null）时保持原行为，不误伤正常的深链还原。
                const paired = await isRelayDevicePaired(ref.deviceId);
                if (cancelled) return;
                if (paired === false) {
                    localStorage.removeItem('current_project');
                    applyProjectRelayScope(null);
                    return;
                }
                // 作用域路由只需 deviceId + projectId（resolveRelayScopeForProject）；
                // name/path 等展示字段由「我的电脑」设备列表后续刷新补齐，URL 还原
                // 阶段先用最小自含对象激活中继作用域。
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
            return;
        }

        if (projects.length === 0) return;
        // 云端数字 id 同步：桌面项目激活期间不参与，避免把刚按 URL 还原的桌面
        // 项目覆盖回 URL 里残留的云端数字 id。
        if ((currentProject as IProject | null)?.backend === 'desktop') return;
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
