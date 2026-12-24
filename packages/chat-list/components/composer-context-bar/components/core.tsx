import React from 'react';
import { ChevronDown, Folder, File, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ProjectFilePickerDialog from 'chat-list/components/file-list-viewer/project-file-picker-dialog';
import CreateProjectDialog from 'chat-list/components/project/create-project-dialog';
import type { CreateProjectVariant } from 'chat-list/components/project/create-project-dialog';
import type { IProject } from 'chat-list/types/api/user';
import { cn } from 'chat-list/lib/utils';
import {
    Popover,
    PopoverTrigger,
    PopoverContent,
} from 'chat-list/components/ui/popover';
import type { ComposerTabId } from '../composer-tab/types';

export interface ComposerTabStripItem {
    id: ComposerTabId;
    label: React.ReactNode;
}

export interface ComposerContextBarCoreProps {
    tabStrip?: ComposerTabStripItem[];
    activeTab: ComposerTabId;
    onTabChange: (tab: ComposerTabId) => void;
    projectLabel: string;
    /** Source-aware icon for the selected project (cloud vs local computer). Desktop core ignores it. */
    projectIcon?: React.ReactNode;
    projectsLoading: boolean;
    canPickFiles: boolean;
    menuOpen: boolean;
    onMenuOpenChange: (open: boolean) => void;
    menuContent: React.ReactNode;
    fileOpen: boolean;
    onFileOpenChange: (open: boolean) => void;
    createDialogOpen: boolean;
    onCreateDialogOpenChange: (open: boolean) => void;
    createVariant: CreateProjectVariant;
    createProject: (values: { name: string; path?: string }) => Promise<IProject>;
    onProjectCreated: (project: IProject) => void | Promise<void>;
    createDisabled?: boolean;
    createDisabledHint?: string;
}

export default function ComposerContextBarCore(props: ComposerContextBarCoreProps) {
    const { t } = useTranslation(['base']);
    const {
        tabStrip,
        activeTab,
        onTabChange,
        projectLabel,
        projectsLoading,
        canPickFiles,
        menuOpen,
        onMenuOpenChange,
        menuContent,
        fileOpen,
        onFileOpenChange,
        createDialogOpen,
        onCreateDialogOpenChange,
        createVariant,
        createProject,
        onProjectCreated,
        createDisabled,
        createDisabledHint,
    } = props;

    return (
        <>
            <div className="flex items-center gap-1.5 px-1 pb-1 pt-1">
                {tabStrip && tabStrip.length > 0 && (
                    <div className="flex items-center rounded-md bg-gray-100 p-0.5 dark:bg-card">
                        {tabStrip.map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => onTabChange(tab.id)}
                                className={cn(
                                    'flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors',
                                    activeTab === tab.id
                                        ? 'bg-white text-gray-900 shadow-sm dark:bg-secondary dark:text-foreground'
                                        : 'text-gray-500 hover:text-gray-800 dark:text-muted-foreground dark:hover:text-foreground',
                                )}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                )}

                {/* Popover (bottom sheet on mobile) instead of DropdownMenu */}
                <Popover open={menuOpen} onOpenChange={onMenuOpenChange}>
                    <PopoverTrigger asChild>
                        <button
                            type="button"
                            className="flex min-w-0 max-w-[220px] items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-gray-700 hover:bg-gray-100 dark:text-foreground dark:hover:bg-accent"
                        >
                            {projectsLoading ? (
                                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-gray-400" />
                            ) : (
                                <Folder className="h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-muted-foreground" />
                            )}
                            <span className="truncate">{projectLabel}</span>
                            <ChevronDown className="h-3 w-3 shrink-0 text-gray-400" />
                        </button>
                    </PopoverTrigger>
                    <PopoverContent side="top" align="start" className="max-h-64 w-56 overflow-y-auto p-1">
                        {menuContent}
                    </PopoverContent>
                </Popover>

                <button
                    type="button"
                    disabled={!canPickFiles}
                    onClick={() => onFileOpenChange(true)}
                    title={t('common.select_files', 'Select files')}
                    className={cn(
                        'flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium',
                        canPickFiles
                            ? 'text-gray-600 hover:bg-gray-100 dark:text-foreground dark:hover:bg-accent'
                            : 'cursor-not-allowed text-gray-300 dark:text-muted-foreground',
                    )}
                >
                    <File className="h-3.5 w-3.5" />
                    {t('common.files', 'Files')}
                </button>
            </div>

            <ProjectFilePickerDialog open={fileOpen} onOpenChange={onFileOpenChange} />

            <CreateProjectDialog
                open={createDialogOpen}
                onOpenChange={onCreateDialogOpenChange}
                variant={createVariant}
                createProject={createProject}
                onCreated={onProjectCreated}
                createDisabled={createDisabled}
                disabledHint={createDisabledHint}
            />
        </>
    );
}