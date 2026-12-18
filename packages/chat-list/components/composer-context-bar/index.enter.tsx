import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { chatHomePath, chatHomePathForProject } from 'chat-list/utils/chat-project-path';
import { projectRefFromProject } from 'chat-list/project-sources/project-ref';
import { resolveTargetLibraryPath } from 'chat-list/project-sources/switch-library-path';
import api from '@api/index';
import type { IProject } from 'chat-list/types/api/user';
import ComposerContextBarCore from './components/core';
import { useComposerContextBarEnter } from './hooks/use-composer-context-bar.enter';
import React from 'react';

/**
 * Enter build: cloud / My Computer tabs above the composer.
 */
export default function ComposerContextBarEnter() {
    // 切换项目须走 chatActions 包装版（写 localStorage.current_project + relay scope）
    const setCurrentProject = chatActions.setCurrentProject;
    const currentProject = useProjectStore((s) => s.currentProject);
    const navigate = useNavigate();
    const location = useLocation();

    const navigateToProject = useCallback(async (project: IProject) => {
        if (project.backend === 'desktop' && project.deviceId) {
            setCurrentProject?.(project);
            navigate(resolveTargetLibraryPath(
                location.pathname,
                chatHomePathForProject(project),
                projectRefFromProject(currentProject || undefined),
                projectRefFromProject(project),
            ));
            return;
        }
        let resolved = project;
        if (project.id === 0 && !project.path) {
            try {
                const res = await api.fileProjectPath({ projectId: 0 });
                resolved = { ...project, path: res?.path ?? '' };
            } catch {
                /* keep original */
            }
        }
        setCurrentProject?.(resolved);
        navigate(resolveTargetLibraryPath(
            location.pathname,
            chatHomePath(resolved.id),
            projectRefFromProject(currentProject || undefined),
            projectRefFromProject(resolved),
        ));
    }, [setCurrentProject, navigate, location.pathname, currentProject]);

    const coreProps = useComposerContextBarEnter(navigateToProject);

    return <ComposerContextBarCore {...coreProps} />;
}