import React, { useCallback, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import SkillsPanelSidebar from 'chat-list/components/skills-panel/sidebar';
import { WorkspaceListSidebarLayout } from 'chat-list/components/workspace-list-sidebar-layout';
import { SallyFileService } from 'chat-list/service/file/sally-file';
import useChatState from 'chat-list/hook/useChatState';
import ChatWorkspace from './chat-workspace';

const SKILLS_SIDEBAR_WIDTH_KEY = 'sally-skills-sidebar-width';

/**
 * SkillsWorkspace — the /skills page.
 *
 * Layout mirrors the files page: skills tree on the left, chat on the right.
 * Selecting a skill file dispatches `open_file_preview`, which ChatWorkspace
 * handles — its preview pane appears between the tree and the chat and
 * collapses again when closed, so the AI can assist with editing skill files.
 */
export default function SkillsWorkspace() {
    const navigate = useNavigate();
    const location = useLocation();
    // Close returns to the project home: strip the trailing `/skills` segment
    // (works for both `/skills` and `/p/{ref}/skills`).
    const projectHome = location.pathname.replace(/\/skills$/, '') || '/';
    const { mergeDataContextItems, removeDataContextItemByType } = useChatState();

    const skillFileService = useMemo(() => new SallyFileService('skills'), []);

    const handleFileSelected = useCallback((rawPath: string) => {
        // Normalize the path for the chat context. The desk server returns
        // "skills/..." but the enterprise server returns "/skills/..."
        // (see enterprise-chat/server/src/routes/sally-file.ts) — the agent
        // file tools expect the workspace-relative form without a leading "/".
        const path = rawPath.replace(/^\/+/, '');
        // Attach the skill file to the chat input context.
        removeDataContextItemByType?.('file');
        mergeDataContextItems?.([{ type: 'file', data: { path } }]);
        // Ask the sibling ChatWorkspace to show the preview pane. `store`
        // names the backing file store (~/.Sally skills) so the read does not
        // rely on path guessing.
        window.dispatchEvent(new CustomEvent('open_file_preview', { detail: { path, store: 'skills' } }));
    }, [removeDataContextItemByType, mergeDataContextItems]);

    return (
        <WorkspaceListSidebarLayout
            storageKey={SKILLS_SIDEBAR_WIDTH_KEY}
            sidebar={(
                <SkillsPanelSidebar
                    onClose={() => navigate(projectHome)}
                    onPreviewFile={handleFileSelected}
                />
            )}
            main={<ChatWorkspace previewResolveService={() => skillFileService} />}
        />
    );
}
