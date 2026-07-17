import React, { useState, useCallback, useMemo } from 'react';
import { X, Wand2 } from 'lucide-react';
import { Button } from 'chat-list/components/ui/button';
import { cn } from 'chat-list/lib/utils';
import FileTreeView from 'chat-list/components/file-tree-view';
import { FileEntry } from 'chat-list/service/file';
import { SallyFileService } from 'chat-list/service/file/sally-file';
import { useTranslation } from 'react-i18next';

interface ISkillsPanelSidebarProps {
    open: boolean;
    onClose: () => void;
    onPreviewFile?: (path: string) => void;
}

const SIDEBAR_MIN_WIDTH = 200;
const SIDEBAR_MAX_WIDTH = 500;
const STORAGE_KEY = 'sally-skills-panel-width';

type TabKey = 'skills' | 'skillhub';

export default function SkillsPanelSidebar(props: ISkillsPanelSidebarProps) {
    const { open, onClose, onPreviewFile } = props;
    const { t } = useTranslation(['base']);

    const [activeTab, setActiveTab] = useState<TabKey>('skills');
    const [panelWidth, setPanelWidth] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem(STORAGE_KEY);
            return saved ? parseInt(saved, 10) : 280;
        }
        return 280;
    });
    const [isDragging, setIsDragging] = useState(false);

    const skillService = useMemo(() => new SallyFileService('skills'), []);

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

    const handleSkillFileClick = useCallback((entry: FileEntry) => {
        if (entry.isDirectory) return;
        onPreviewFile?.(entry.path);
    }, [onPreviewFile]);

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
                {/* Tab bar — matches file-list-viewer/index.desk.tsx pattern */}
                <div className="flex items-center border-b dark:border-slate-800 shrink-0 h-8">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setActiveTab('skills')}
                        className={cn(
                            'flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-none h-8 border-b-2 -mb-[1px]',
                            activeTab === 'skills'
                                ? 'border-primary text-primary'
                                : 'border-transparent text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-300'
                        )}
                    >
                        <Wand2 className="h-3.5 w-3.5" />
                        {t('common.skill', 'Skills')}
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setActiveTab('skillhub')}
                        className={cn(
                            'flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-none h-8 border-b-2 -mb-[1px]',
                            activeTab === 'skillhub'
                                ? 'border-primary text-primary'
                                : 'border-transparent text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-300'
                        )}
                    >
                        SkillHub
                    </Button>
                    <div className="ml-auto flex items-center gap-0.5 mr-2">
                        <button
                            onClick={onClose}
                            className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-gray-600 dark:hover:text-slate-300 shrink-0"
                            title={t('common.close', 'Close')}
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {/* Tab Content */}
                <div className="flex-1 overflow-hidden">
                    {activeTab === 'skills' ? (
                        <div className="h-full overflow-y-auto">
                            <FileTreeView
                                rootPath=""
                                fileService={skillService}
                                onFileClick={handleSkillFileClick}
                            />
                        </div>
                    ) : (
                        <div className="flex flex-col items-center justify-center h-full text-center px-4">
                            <Wand2 className="h-10 w-10 text-gray-300 dark:text-slate-600 mb-3" />
                            <span className="text-sm text-gray-500 dark:text-slate-400 font-medium">SkillHub</span>
                            <span className="text-xs text-gray-400 dark:text-slate-500 mt-1">
                                {t('common.coming_soon', 'Coming soon...')}
                            </span>
                        </div>
                    )}
                </div>
            </div>

            {/* Right resize handle */}
            <div
                onMouseDown={handleMouseDown}
                className={cn(
                    'absolute top-0 -right-[5px] w-1.5 h-full cursor-col-resize hover:bg-primary/40 active:bg-primary transition-colors z-30',
                    open ? '' : 'hidden'
                )}
            />
        </div>
    );
}
