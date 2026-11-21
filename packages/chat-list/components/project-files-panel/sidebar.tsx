import React from 'react';
import FileListViewer from 'chat-list/components/file-list-viewer';

interface IProjectFilesSidebarProps {
    onClose: () => void;
    onPreviewFile?: (path: string) => void;
    /** Path of the file currently being loaded for preview (shows a spinner on the tree node) */
    previewLoadingPath?: string | null;
}

export default function ProjectFilesSidebar(props: IProjectFilesSidebarProps) {
    const { onClose, onPreviewFile, previewLoadingPath } = props;

    return (
        <div className="h-full w-full border-r border-gray-200 dark:border-slate-800 bg-white dark:bg-black overflow-hidden">
            <div className="h-full flex flex-col overflow-hidden">
                {/* File list content */}
                <FileListViewer
                    hideHeader={true}
                    hideUpload={false}
                    className="h-full"
                    onPreviewFile={onPreviewFile}
                    previewLoadingPath={previewLoadingPath}
                    onClose={onClose}
                />
            </div>
        </div>
    );
}