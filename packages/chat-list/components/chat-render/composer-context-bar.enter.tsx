import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useChatState from 'chat-list/hook/useChatState';
import ComposerContextBarBase from 'chat-list/components/chat-render/composer-context-bar-base';
import { chatHomePath, chatHomePathForProject } from 'chat-list/utils/chat-project-path';
import api from '@api/index';
import type { IProject } from 'chat-list/types/api/user';

/**
 * Enterprise (enter) build: Cloud | Desktop switch above the composer.
 *
 * - Cloud = the same-origin enterprise server (legacy numeric `/p/:id` URLs).
 * - Desktop = relay-connected computers; selecting a project switches the
 *   relay scope so chat requests are executed on that computer.
 *
 * NOTE: must import the `-base` file; importing `.../composer-context-bar`
 * here would resolve back to this very file (webpack `.enter.tsx` extension
 * priority) and cause an infinite self-import loop (OOM at build/runtime).
 *
 * Project switching follows the enterprise sidebar convention (direct
 * setCurrentProject + numeric URL) instead of URL-driven sync: desktop
 * tokens (`desktop:<deviceId>:<id>`) are non-numeric and skipped by
 * useProjectUrlSync, and `/` (default project) is a no-op there too.
 */
export default function ComposerContextBarEnter() {
    const { setCurrentProject } = useChatState();
    const navigate = useNavigate();

    const navigateToProject = useCallback(async (project: IProject) => {
        if (project.backend === 'desktop' && project.deviceId) {
            // 桌面项目：与左侧「我的电脑」一致，直接写 store 并导航到专属 URL
            //（token 由 chatHomePathForProject 统一生成，含电脑端默认项目 id=0）
            setCurrentProject?.(project);
            navigate(chatHomePathForProject(project));
            return;
        }
        // 云端项目：默认项目（id 0）需补拉沙箱路径（与左侧项目列表同款）
        let resolved = project;
        if (project.id === 0 && !project.path) {
            try {
                const res = await api.fileProjectPath({ projectId: 0 });
                resolved = { ...project, path: res?.path ?? '' };
            } catch {
                /* 路径拉取失败时保留原对象，不阻塞切换 */
            }
        }
        setCurrentProject?.(resolved);
        navigate(chatHomePath(resolved.id));
    }, [setCurrentProject, navigate]);

    return (
        <ComposerContextBarBase
            showDeviceToggle
            navigateToProject={navigateToProject}
        />
    );
}
