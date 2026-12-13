import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import useChatState from 'chat-list/hook/useChatState';
import useProjectSourcePlugins from 'chat-list/hook/useProjectSourcePlugins';
import { ProjectSourceConflictError } from 'chat-list/project-sources/store';
import { useAlert } from 'chat-list/components/ui/use-alert';
import { listCatalogPlugins } from 'chat-list/project-sources/registry';
import { loadProjectSourcePlugins } from 'chat-list/project-sources/store';
import type { ProjectSourceBuild } from 'chat-list/project-sources/types';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from 'chat-list/components/ui/dialog';
import { cn } from 'chat-list/lib/utils';

function detectBuild(): ProjectSourceBuild {
    if (typeof window !== 'undefined' && (window as any).electronAPI) {
        return 'desk';
    }
    return 'enter';
}

export interface AddProjectSourceDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onAdded?: (instanceId: string, typeId: string) => void;
}

export default function AddProjectSourceDialog(props: AddProjectSourceDialogProps) {
    const { open, onOpenChange, onAdded } = props;
    const { t } = useTranslation(['base']);
    const { currentProject } = useChatState();
    const { projectRef, addPlugin } = useProjectSourcePlugins();
    const { showAlert } = useAlert();
    const build = detectBuild();

    const catalog = useMemo(() => {
        if (!currentProject) return [];
        const ctx = { build, project: currentProject };
        const installed = projectRef ? loadProjectSourcePlugins(projectRef) : [];
        const installedTypes = new Set(installed.map((p) => p.typeId));
        return listCatalogPlugins(ctx).filter((plugin) => {
            if (!plugin.meta.allowMultiple && installedTypes.has(plugin.meta.typeId)) {
                return false;
            }
            return true;
        });
    }, [build, currentProject, projectRef, open]);

    const handlePick = async (typeId: string) => {
        try {
            const instance = await addPlugin(typeId);
            onOpenChange(false);
            onAdded?.(instance.id, typeId);
        } catch (e) {
            if (e instanceof ProjectSourceConflictError) {
                showAlert({
                    title: t('desk.source_already_added', 'Already added'),
                    description: t('desk.source_already_added_desc', 'This project already has that source. Remove it first to re-add.'),
                    confirmText: t('common.got_it', 'Got it'),
                });
                return;
            }
            console.error('add project source failed', e);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{t('desk.add_project_source', 'Add source')}</DialogTitle>
                    <DialogDescription>
                        {t('desk.add_project_source_desc', 'Add an integration to this project. Files are always available.')}
                    </DialogDescription>
                </DialogHeader>
                <div className="flex flex-col gap-1 py-1">
                    {catalog.length === 0 ? (
                        <p className="text-sm text-muted-foreground px-1 py-4 text-center">
                            {t('desk.no_sources_available', 'No additional sources available for this project.')}
                        </p>
                    ) : catalog.map((plugin) => {
                        const Icon = plugin.meta.icon;
                        return (
                            <button
                                key={plugin.meta.typeId}
                                type="button"
                                onClick={() => void handlePick(plugin.meta.typeId)}
                                className={cn(
                                    'flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-left text-sm',
                                    'hover:bg-gray-100 dark:hover:bg-accent transition-colors',
                                )}
                            >
                                <Icon className="h-4 w-4 text-primary shrink-0" />
                                <span>{t(plugin.meta.labelKey, plugin.meta.typeId)}</span>
                            </button>
                        );
                    })}
                </div>
            </DialogContent>
        </Dialog>
    );
}