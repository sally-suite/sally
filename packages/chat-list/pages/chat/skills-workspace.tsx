import React, { useCallback, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import SkillsPanelSidebar from 'chat-list/components/skills-panel/sidebar';
import { SallyFileService } from 'chat-list/service/file/sally-file';
import useChatState from 'chat-list/hook/useChatState';
import ChatWorkspace from './chat-workspace';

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
        // Ask the sibling ChatWorkspace to show the preview pane.
        window.dispatchEvent(new CustomEvent('open_file_preview', { detail: { path } }));
    }, [removeDataContextItemByType, mergeDataContextItems]);

    return (
        <div className="h-full w-full flex overflow-hidden">
            <div className="h-full w-72 flex-shrink-0 min-w-0">
                <SkillsPanelSidebar
                    onClose={() => navigate(projectHome)}
                    onPreviewFile={handleFileSelected}
                />
            </div>
            <div className="flex-1 min-w-0 h-full">
                <ChatWorkspace previewResolveService={() => skillFileService} />
            </div>
        </div>
    );
}
