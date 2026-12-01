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

/**
 * 移动端变体：顶栏不再内联 tab 条（云端/我的电脑），只留「项目名 ▾ + Files」，
 * tab 选择挪进项目选择的底部 Sheet 顶部做成分段选择器——Sheet 内宽度充足，
 * 切 tab 时面板保持打开、下方列表原地刷新。
 *
 * Props 与桌面版 core.tsx 完全一致（hook 无需感知构建形态）。
 */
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
                        {/* 列表区限高滚动：Sheet 本身 max-h-85dvh，这里再收一档留出分段选择器与安全区 */}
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
