import React, { useState } from 'react';
import { cn } from 'chat-list/lib/utils';
import FileListViewer from 'chat-list/components/file-list-viewer';
import { ColResizeDragShield } from 'chat-list/components/col-resize-drag-shield';
import { useColResizeDrag } from 'chat-list/hook/useColResizeDrag';

interface IProjectFilesSidebarProps {
    open: boolean;
    onClose: () => void;
    onPreviewFile?: (path: string) => void;
    /** Path of the file currently being loaded for preview (shows a spinner on the tree node) */
    previewLoadingPath?: string | null;
}

const SIDEBAR_MIN_WIDTH = 200;
const SIDEBAR_MAX_WIDTH = 500;
const STORAGE_KEY = 'sally-project-files-width';

export default function ProjectFilesSidebar(props: IProjectFilesSidebarProps) {
    const { open, onClose, onPreviewFile, previewLoadingPath } = props;
    const [panelWidth, setPanelWidth] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem(STORAGE_KEY);
            return saved ? parseInt(saved, 10) : 280;
        }
        return 280;
    });
    const { isDragging, handlePointerDown: handleResizePointerDown } = useColResizeDrag(
        () => panelWidth,
        (newWidth) => {
            setPanelWidth(newWidth);
            localStorage.setItem(STORAGE_KEY, String(newWidth));
        },
        {
            min: SIDEBAR_MIN_WIDTH,
            max: SIDEBAR_MAX_WIDTH,
            resolveWidth: (startWidth, deltaX) => startWidth + deltaX,
        },
    );


    return (
        <div
            className={cn(
                'h-full border-r border-gray-200 dark:border-slate-800 bg-white dark:bg-black overflow-visible flex-shrink-0 relative',
                open ? '' : 'w-0',
                !isDragging && 'transition-[width] duration-200'
            )}
            style={{ width: open ? `${panelWidth}px` : '0px' }}
        >
            <div className={cn(
                'h-full flex flex-col overflow-hidden',
                open ? 'opacity-100' : 'opacity-0 pointer-events-none'
            )}>
                {/* Sidebar Header */}
                {/* <div className="flex items-center justify-between h-8 px-3 border-b dark:border-slate-800 shrink-0">
                    <span className="text-sm font-semibold text-gray-800 dark:text-slate-100">
                        {t('common.files', 'Files')}
                    </span>
                    <button
                        onClick={onClose}
                        className="p-1 rounded-md text-gray-400 dark:text-slate-500 hover:text-primary hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                        title="Close"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div> */}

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

            <ColResizeDragShield active={isDragging} />
            {/* Right resize handle */}
            <div
                role="separator"
                aria-orientation="vertical"
                onPointerDown={handleResizePointerDown}
                className={cn(
                    'absolute top-0 -right-[5px] w-1.5 h-full cursor-col-resize hover:bg-primary/40 active:bg-primary transition-colors z-30 touch-none',
                    open ? '' : 'hidden'
                )}
            />
        </div>
    );
}