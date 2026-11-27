import React, { useState } from 'react';
import {
    FolderOpen,
    ChevronLeft,
    ExternalLink,
} from "lucide-react";
import {
    Sheet,
    SheetContent,
    SheetTrigger,
} from "chat-list/components/ui/sheet";
import Tooltip from 'chat-list/components/tooltip';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import useChatState from 'chat-list/hook/useChatState';
import FileListViewer from 'chat-list/components/file-list-viewer';
import api from '@api/index';

interface IProjectFilesPanelProps {
    className?: string;
}

export default function ProjectFilesPanel(props: IProjectFilesPanelProps) {
    const { className } = props;
    const { t } = useTranslation(['base']);
    const { currentProject } = useChatState();
    const [sheetOpen, setSheetOpen] = useState(false);

    const handleOpenProjectFolder = async () => {

        if (typeof currentProject?.path == 'undefined') {
            return;
        }

        api.fileOpen({
            projectId: currentProject?.id,
            filePath: currentProject?.path,
        })

    };

    return (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetTrigger asChild>
                <div className={cn(className)}>
                    <Tooltip tip={t('common.project_files', 'Project Files')}>
                        <div className='w-auto border-none px-1 py-3 cursor-pointer hover:text-primary transition-colors'>
                            <FolderOpen height={18} width={18} />
                        </div>
                    </Tooltip>
                </div>
            </SheetTrigger>

            <SheetContent side="right" className="p-0 w-80 sm:w-96 flex flex-col h-full pointer-events-auto gap-0">
                {/* Header */}
                <div className="flex items-center justify-between px-2 py-2 border-b shrink-0">
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setSheetOpen(false)}
                            className="p-1 rounded-md text-gray-400 hover:text-primary hover:bg-primary/8 transition-colors"
                            title={t('common.close', 'Close')}
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </button>
                        <span className="text-sm font-semibold text-gray-800">
                            {t('common.project_files', 'Project Files')}
                        </span>
                        {currentProject && (
                            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-primary/8 text-primary text-[10px] font-medium">
                                <FolderOpen className="h-2.5 w-2.5" />
                                {currentProject.name}
                            </span>
                        )}
                    </div>
                </div>

                {/* Project path bar — click to open in Finder/file-manager */}
                {/* {currentProject?.storage == 'local' && currentProject?.path && (
                    <div
                        className="flex items-center gap-1 px-3 py-1.5 border-b text-[11px] text-gray-500 dark:text-muted-foreground cursor-pointer hover:text-primary hover:bg-primary/5 transition-colors"
                        onClick={handleOpenProjectFolder}
                        title={t('common.open_project_folder', 'Open project folder')}
                    >
                        <span className="truncate flex-1 font-mono">{currentProject.path}</span>
                        <ExternalLink className="h-3 w-3 flex-shrink-0" />
                    </div>
                )} */}

                <FileListViewer hideHeader hideUpload={false} onClose={() => setSheetOpen(false)} />
            </SheetContent>
        </Sheet>
    );
}
