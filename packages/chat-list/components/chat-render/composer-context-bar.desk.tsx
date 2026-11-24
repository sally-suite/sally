import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import ComposerContextBar from 'chat-list/components/chat-render/composer-context-bar-base';
import useChatState from 'chat-list/hook/useChatState';
import { chatHomePathForProject } from 'chat-list/utils/chat-project-path';
import type { IProject } from 'chat-list/types/api/user';

/**
 * Desk variant of the composer context bar. The Local/Cloud switch is only
 * rendered when a cloud (enterprise server) session is connected; otherwise
 * the bar behaves like the standard version (local projects only).
 *
 * Project switching is URL-driven: selecting a project (or flipping the
 * Local/Cloud scope, which lands on that scope's default project) navigates
 * to `/p/{backend}:{sourceId}:{id}`, and useProjectUrlSync applies it.
 */
export default function ComposerContextBarDesk() {
    const { user } = useChatState();
    const navigate = useNavigate();
    const connectedToCloud = !!user?.isRemoteAuthenticated;

    const navigateToProject = useCallback(
        (project: IProject) => navigate(chatHomePathForProject(project)),
        [navigate],
    );

    return (
        <ComposerContextBar
            showBackendToggle={connectedToCloud}
            groupRemoteBySource={connectedToCloud}
            navigateToProject={navigateToProject}
        />
    );
}
