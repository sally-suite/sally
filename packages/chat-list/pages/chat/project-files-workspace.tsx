import React, { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ProjectFilesSidebar from 'chat-list/components/project-files-panel/sidebar';
import { WorkspaceListSidebarLayout } from 'chat-list/components/workspace-list-sidebar-layout';
import useChatState from 'chat-list/hook/useChatState';
import ChatWorkspace from './chat-workspace';

const PROJECT_FILES_SIDEBAR_WIDTH_KEY = 'sally-project-files-sidebar-width';

/**
 * ProjectFilesWorkspace — the /files page (toggled by the "files panel" button).
 *
 * Layout: project file tree on the left, chat on the right. Selecting a file
 * dispatches `open_file_preview`, which ChatWorkspace handles — its preview
 * pane appears between the file tree and the chat and collapses again when
 * the preview is closed.
 */
export default function ProjectFilesWorkspace() {
    const navigate = useNavigate();
    const location = useLocation();
    // Close returns to the project home: strip the trailing `/files` segment
    // (works for both `/files` and `/p/{ref}/files`).
    const projectHome = location.pathname.replace(/\/files$/, '') || '/';
    const { mergeDataContextItems, removeDataContextItemByType } = useChatState();

    const handlePreviewFile = useCallback((path: string) => {
        // Attach the file to the chat input context.
        removeDataContextItemByType?.('file');
        mergeDataContextItems?.([{ type: 'file', data: { path } }]);
        // Ask the sibling ChatWorkspace to show the preview pane. `store` names
        // the backing file store so the read does not rely on path guessing.
        window.dispatchEvent(new CustomEvent('open_file_preview', { detail: { path, store: 'project' } }));
    }, [removeDataContextItemByType, mergeDataContextItems]);

    return (
        <WorkspaceListSidebarLayout
            storageKey={PROJECT_FILES_SIDEBAR_WIDTH_KEY}
            sidebar={(
                <ProjectFilesSidebar
                    onClose={() => navigate(projectHome)}
                    onPreviewFile={handlePreviewFile}
                />
            )}
            main={<ChatWorkspace editorOpenMode="external" />}
        />
    );
}
