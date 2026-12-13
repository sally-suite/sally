import React, { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import SkillsPanelSidebar from 'chat-list/components/skills-panel/sidebar';
import useChatState from 'chat-list/hook/useChatState';
import { chatHomePathForProject } from 'chat-list/utils/chat-project-path';
import { SkillsLibraryShell } from './skills-library-shell';

const SKILLS_SIDEBAR_WIDTH_KEY = 'sally-skills-sidebar-width';

/**
 * `/skills` — global skills library (not a project content source).
 * Chat column uses the currently selected project; skill files use `store: skills`.
 */
export default function SkillsWorkspace() {
    const navigate = useNavigate();
    const { mergeDataContextItems, removeDataContextItemByType, currentProject } = useChatState();

    const projectHome = chatHomePathForProject(currentProject || { id: 0, backend: 'local' });

    const attachSkillToChat = useCallback((path: string) => {
        removeDataContextItemByType?.('file');
        mergeDataContextItems?.([{ type: 'file', data: { path } }]);
    }, [removeDataContextItemByType, mergeDataContextItems]);

    return (
        <SkillsLibraryShell
            sidebarStorageKey={SKILLS_SIDEBAR_WIDTH_KEY}
            onAttachSkillToChat={attachSkillToChat}
            sidebar={(
                <SkillsPanelSidebar
                    onClose={() => navigate(projectHome)}
                />
            )}
        />
    );
}