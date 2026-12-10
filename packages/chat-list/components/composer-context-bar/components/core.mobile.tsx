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
import type { ComposerContextBarCoreProps, ComposerTabStripItem } from './core';
import { useBackClose } from 'chat-list/hook/useBackClose';

/** Mobile: tabs live inside project picker sheet; same props as core.tsx. */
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

    // 移动端返回键/手势：先关闭文件选择底部弹窗，而不是退出应用
    useBackClose(fileOpen, () => onFileOpenChange(false));

    const renderTabSegment = (tab: ComposerTabStripItem) => (
        <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={cn(
                'flex min-w-0 flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors',
                activeTab === tab.id
                    ? 'bg-white text-gray-900 shadow-sm dark:bg-secondary dark:text-foreground'
                    : 'text-gray-500 active:text-gray-800 dark:text-muted-foreground dark:active:text-foreground',
            )}
        >
            {tab.label}
        </button>
    );

    return (
        <>
            <div className="flex items-center gap-1.5 px-1 pb-1 pt-1">
                <Popover open={menuOpen} onOpenChange={onMenuOpenChange}>
                    <PopoverTrigger asChild>
                        <button
                            type="button"
                            className="flex min-w-0 flex-1 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-gray-700 active:bg-gray-100 dark:text-foreground dark:active:bg-accent"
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
                    <PopoverContent className="p-2">
                        {tabStrip && tabStrip.length > 0 && (
                            <div className="mb-2 flex items-center rounded-lg bg-gray-100 p-0.5 dark:bg-card">
                                {tabStrip.map(renderTabSegment)}
                            </div>
                        )}
                        {/* Scrollable list below tab segment inside the sheet */}
                        <div className="max-h-[50dvh] overflow-y-auto">
                            {menuContent}
                        </div>
                    </PopoverContent>
                </Popover>

                <button
                    type="button"
                    disabled={!canPickFiles}
                    onClick={() => onFileOpenChange(true)}
                    title={t('common.select_files', 'Select files')}
                    className={cn(
                        'flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium',
                        canPickFiles
                            ? 'text-gray-600 active:bg-gray-100 dark:text-foreground dark:active:bg-accent'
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
