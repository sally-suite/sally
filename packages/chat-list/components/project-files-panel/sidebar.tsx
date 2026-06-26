import React, { useState, useCallback } from 'react';
import { X } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import FileListViewer from 'chat-list/components/file-list-viewer';
import { useTranslation } from 'react-i18next';
import useChatState from 'chat-list/hook/useChatState';

interface IProjectFilesSidebarProps {
    open: boolean;
    onClose: () => void;
}

const SIDEBAR_MIN_WIDTH = 200;
const SIDEBAR_MAX_WIDTH = 500;
const STORAGE_KEY = 'sally-project-files-width';

export default function ProjectFilesSidebar(props: IProjectFilesSidebarProps) {
    const { open, onClose } = props;
    const { setDataContext, dataContext, messages, fileList, setFileList, currentProject } = useChatState();

    const { t } = useTranslation(['base']);
    const [panelWidth, setPanelWidth] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem(STORAGE_KEY);
            return saved ? parseInt(saved, 10) : 280;
        }
        return 280;
    });
    const [isDragging, setIsDragging] = useState(false);

    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        setIsDragging(true);
        const startX = e.clientX;
        const startWidth = panelWidth;

        const handleMouseMove = (moveEvent: MouseEvent) => {
            const newWidth = Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, startWidth + (moveEvent.clientX - startX)));
            setPanelWidth(newWidth);
            localStorage.setItem(STORAGE_KEY, String(newWidth));
        };

        const handleMouseUp = () => {
            setIsDragging(false);
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
    }, [panelWidth]);

    const handleClick = useCallback(() => {
        const electronAPI = (window as any).electronAPI;
        if (currentProject?.path && electronAPI?.openPath) {
            electronAPI.openPath(currentProject?.path);
        }
    }, [currentProject]);

    return (
        <div
            className={cn(
                'h-full border-r border-gray-200 dark:border-slate-800 bg-white dark:bg-black overflow-hidden flex-shrink-0 relative',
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
                <div className="flex items-center justify-between px-3 py-2 border-b dark:border-slate-800 shrink-0">
                    <span className="text-sm font-semibold text-gray-800 dark:text-slate-100">
                        {t('common.files', 'Files')}
                    </span>
                    {/* {
                        currentProject?.storage == 'local' && (
                            <div
                                className='flex-1 ml-1 text-sm text-gray-500 dark:text-slate-400 whitespace-nowrap overflow-hidden text-ellipsis cursor-pointer hover:underline'
                                onClick={handleClick}
                                title='Open in file manager'
                            >
                                ({currentProject?.path})
                            </div>
                        )
                    } */}

                    <button
                        onClick={onClose}
                        className="p-1 rounded-md text-gray-400 dark:text-slate-500 hover:text-primary hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                        title="Close"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* File list content */}
                <FileListViewer
                    hideHeader
                    hideUpload={false}
                    className="h-full"
                />
            </div>

            {/* Right resize handle */}
            <div
                onMouseDown={handleMouseDown}
                className={cn(
                    'absolute top-0 right-0 w-1.5 h-full cursor-col-resize hover:bg-primary/40 active:bg-primary transition-colors z-30',
                    open ? '' : 'hidden'
                )}
            />
        </div>
    );
}