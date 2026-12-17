import React, { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ProjectFilesSidebar from 'chat-list/components/project-files-panel/sidebar';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useWorkspacePreview } from 'chat-list/workspace-preview/context';
import { ProjectWorkspaceShell } from './project-workspace-main';

const PROJECT_FILES_SIDEBAR_WIDTH_KEY = 'sally-project-files-sidebar-width';

function ProjectFilesSidebarBridge(props: { onClose: () => void }) {
    const preview = useWorkspacePreview();
    const mergeDataContextItems = useComposerStore((s) => s.mergeDataContextItems);
    const removeDataContextItemByType = useComposerStore((s) => s.removeDataContextItemByType);

    const handlePreviewFile = useCallback((path: string) => {
        removeDataContextItemByType?.('file');
        mergeDataContextItems?.([{ type: 'file', data: { path } }]);
        preview.openProjectFilePreview(path, 'project');
    }, [mergeDataContextItems, removeDataContextItemByType, preview]);

    return (
        <ProjectFilesSidebar
            onClose={props.onClose}
            onPreviewFile={handlePreviewFile}
            previewLoadingPath={preview.previewLoadingPath}
        />
    );
}

/**
 * ProjectFilesWorkspace — `/files` route (core files source).
 */
export default function ProjectFilesWorkspace() {
    const navigate = useNavigate();
    const location = useLocation();
    const projectHome = location.pathname.replace(/\/files$/, '') || '/';

    return (
        <ProjectWorkspaceShell
            sidebarStorageKey={PROJECT_FILES_SIDEBAR_WIDTH_KEY}
            editorOpenMode="external"
            sidebar={(
                <ProjectFilesSidebarBridge onClose={() => navigate(projectHome)} />
            )}
        />
    );
}