import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useChatState from 'chat-list/hook/useChatState';
import { chatHomePathForProject } from 'chat-list/utils/chat-project-path';
import type { IProject } from 'chat-list/types/api/user';
import ComposerContextBarCore from './components/core';
import { useComposerContextBarDesk } from './hooks/use-composer-context-bar.desk';
import React from 'react';
import { isRemoteAuthenticated } from 'chat-list/local/remote';

/**
 * Desk build: 本地 / 云端 tabs when connected to an enterprise server.
 * Scope is applied from the selected project when navigating.
 */
export default function ComposerContextBarDesk() {
    const { user } = useChatState();
    const navigate = useNavigate();
    // 首屏先用 localStorage 里的 token 判断，避免等 checkUserState 才露出 Tab；
    // 登出后 user 会显式 false，仍以服务端校验结果为准。
    const connectedToCloud = user?.isRemoteAuthenticated ?? isRemoteAuthenticated();

    const navigateToProject = useCallback(
        (project: IProject) => navigate(chatHomePathForProject(project)),
        [navigate],
    );

    const coreProps = useComposerContextBarDesk(navigateToProject, connectedToCloud);

    return <ComposerContextBarCore {...coreProps} />;
}