import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import useChatState from 'chat-list/hook/useChatState';
import { chatHomePathForProject, projectHomeWithActiveView } from 'chat-list/utils/chat-project-path';
import type { IProject } from 'chat-list/types/api/user';
import ComposerContextBarCore from './components/core';
import { useComposerContextBarDesk } from './hooks/use-composer-context-bar.desk';
import React from 'react';
import { isRemoteAuthenticated } from 'chat-list/local/remote';

/**
 * Desk build: local / cloud tabs when connected to an enterprise server.
 * Scope is applied from the selected project when navigating.
 */
export default function ComposerContextBarDesk() {
    const { user } = useChatState();
    const navigate = useNavigate();
    const location = useLocation();
    // Use localStorage token on first paint; after logout user is explicitly false (server check wins).
    const connectedToCloud = user?.isRemoteAuthenticated ?? isRemoteAuthenticated();

    const navigateToProject = useCallback(
        (project: IProject) => navigate(
            projectHomeWithActiveView(location.pathname, chatHomePathForProject(project)),
        ),
        [navigate, location.pathname],
    );

    const coreProps = useComposerContextBarDesk(navigateToProject, connectedToCloud);

    return <ComposerContextBarCore {...coreProps} />;
}