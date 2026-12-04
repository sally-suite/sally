import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useChatState from 'chat-list/hook/useChatState';
import { chatHomePath, chatHomePathForProject } from 'chat-list/utils/chat-project-path';
import api from '@api/index';
import type { IProject } from 'chat-list/types/api/user';
import ComposerContextBarCore from './components/core';
import { useComposerContextBarEnter } from './hooks/use-composer-context-bar.enter';
import React from 'react';

/**
 * Enter build: cloud / My Computer tabs above the composer.
 */
export default function ComposerContextBarEnter() {
    const { setCurrentProject } = useChatState();
    const navigate = useNavigate();

    const navigateToProject = useCallback(async (project: IProject) => {
        if (project.backend === 'desktop' && project.deviceId) {
            setCurrentProject?.(project);
            navigate(chatHomePathForProject(project));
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
        navigate(chatHomePath(resolved.id));
    }, [setCurrentProject, navigate]);

    const coreProps = useComposerContextBarEnter(navigateToProject);

    return <ComposerContextBarCore {...coreProps} />;
}