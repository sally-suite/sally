import React, { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ProjectFilesSidebar from 'chat-list/components/project-files-panel/sidebar';
import useChatState from 'chat-list/hook/useChatState';
import ChatWorkspace from './chat-workspace';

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
        // Ask the sibling ChatWorkspace to show the preview pane.
        window.dispatchEvent(new CustomEvent('open_file_preview', { detail: { path } }));
    }, [removeDataContextItemByType, mergeDataContextItems]);

    return (
        <div className="h-full w-full flex overflow-hidden">
            <div className="h-full w-72 flex-shrink-0 min-w-0">
                <ProjectFilesSidebar
                    onClose={() => navigate(projectHome)}
                    onPreviewFile={handlePreviewFile}
                />
            </div>
            <div className="flex-1 min-w-0 h-full">
                {/* editorOpenMode="external"：与聊天主页一致，OnlyOffice 可编辑文档
                    的预览工具栏显示编辑按钮，浏览器中新页签打开编辑工作台 */}
                <ChatWorkspace editorOpenMode="external" />
            </div>
        </div>
    );
}
