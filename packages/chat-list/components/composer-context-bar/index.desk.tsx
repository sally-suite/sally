import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import useChatState from 'chat-list/hook/useChatState';
import { chatHomePathForProject } from 'chat-list/utils/chat-project-path';
import { projectRefFromProject } from 'chat-list/project-sources/project-ref';
import { resolveTargetLibraryPath } from 'chat-list/project-sources/switch-library-path';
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
    const { user, currentProject } = useChatState();
    const navigate = useNavigate();
    const location = useLocation();
    // Use localStorage token on first paint; after logout user is explicitly false (server check wins).
    const connectedToCloud = user?.isRemoteAuthenticated ?? isRemoteAuthenticated();

    const navigateToProject = useCallback(
        (project: IProject) => navigate(
            resolveTargetLibraryPath(
                location.pathname,
                chatHomePathForProject(project),
                projectRefFromProject(currentProject || undefined),
                projectRefFromProject(project),
            ),
        ),
        [navigate, location.pathname, currentProject],
    );

    const coreProps = useComposerContextBarDesk(navigateToProject, connectedToCloud);

    return <ComposerContextBarCore {...coreProps} />;
}