import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import useProjectSourcePlugins from 'chat-list/hook/useProjectSourcePlugins';
import { ProjectSourceConflictError } from 'chat-list/project-sources/store';
import { useAlert } from 'chat-list/components/ui/use-alert';
import {
    getProjectSourcePlugin,
    listCatalogPlugins,
    validateProjectSourceConfig,
} from 'chat-list/project-sources/registry';
import { loadProjectSourcePlugins } from 'chat-list/project-sources/store';
import type { ProjectSourceBuild } from 'chat-list/project-sources/types';
import { Button } from 'chat-list/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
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

type Step = 'catalog' | 'config';

export default function AddProjectSourceDialog(props: AddProjectSourceDialogProps) {
    const { open, onOpenChange, onAdded } = props;
    const { t } = useTranslation(['base', 'zotero']);
    const { currentProject } = useChatState();
    const { projectRef, addPlugin } = useProjectSourcePlugins();
    const { showAlert } = useAlert();
    const build = detectBuild();

    const [step, setStep] = useState<Step>('catalog');
    const [pendingTypeId, setPendingTypeId] = useState<string | null>(null);
    const [draftConfig, setDraftConfig] = useState<Record<string, unknown>>({});
    const [adding, setAdding] = useState(false);

    const resetFlow = useCallback(() => {
        setStep('catalog');
        setPendingTypeId(null);
        setDraftConfig({});
        setAdding(false);
    }, []);

    const handleOpenChange = useCallback((next: boolean) => {
        if (!next) resetFlow();
        onOpenChange(next);
    }, [onOpenChange, resetFlow]);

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

    const pendingPlugin = pendingTypeId ? getProjectSourcePlugin(pendingTypeId) : undefined;
    const ConfigPanel = pendingPlugin?.ConfigPanel;
    const validation = pendingTypeId ? validateProjectSourceConfig(pendingTypeId, draftConfig) : { ok: true };

    const finishAdd = useCallback(async (typeId: string, config?: Record<string, unknown>) => {
        setAdding(true);
        try {
            const instance = await addPlugin(typeId, config ? { config } : undefined);
            handleOpenChange(false);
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
        } finally {
            setAdding(false);
        }
    }, [addPlugin, handleOpenChange, onAdded, showAlert, t]);

    const handlePick = (typeId: string) => {
        const plugin = getProjectSourcePlugin(typeId);
        if (plugin?.ConfigPanel && currentProject) {
            setPendingTypeId(typeId);
            setDraftConfig({});
            setStep('config');
            return;
        }
        void finishAdd(typeId);
    };

    const handleConfirmConfig = () => {
        if (!pendingTypeId) return;
        const result = validateProjectSourceConfig(pendingTypeId, draftConfig);
        if (!result.ok) {
            showAlert({
                title: t('desk.source_config_required', 'Configuration required'),
                description: t(result.messageKey || 'desk.source_config_incomplete', 'Complete the setup above before adding this source.'),
                confirmText: t('common.got_it', 'Got it'),
            });
            return;
        }
        void finishAdd(pendingTypeId, draftConfig);
    };

    const pendingLabel = pendingPlugin
        ? t(pendingPlugin.meta.labelKey, pendingPlugin.meta.typeId)
        : '';

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>
                        {step === 'catalog'
                            ? t('desk.add_project_source', 'Add source')
                            : t('desk.add_project_source_configure', 'Configure {{name}}', { name: pendingLabel })}
                    </DialogTitle>
                    <DialogDescription>
                        {step === 'catalog'
                            ? t('desk.add_project_source_desc', 'Add an integration to this project. Files are always available.')
                            : t('desk.add_project_source_configure_desc', 'Complete setup, then add this source to the project.')}
                    </DialogDescription>
                </DialogHeader>

                {step === 'catalog' && (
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
                                    onClick={() => handlePick(plugin.meta.typeId)}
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
                )}

                {step === 'config' && pendingPlugin?.ConfigPanel && currentProject && (
                    <pendingPlugin.ConfigPanel
                        project={currentProject}
                        build={build}
                        config={draftConfig}
                        onConfigChange={setDraftConfig}
                    />
                )}

                {step === 'config' && (
                    <DialogFooter className="flex-row gap-2 sm:justify-between">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8"
                            onClick={() => {
                                setStep('catalog');
                                setPendingTypeId(null);
                                setDraftConfig({});
                            }}
                            disabled={adding}
                        >
                            <ChevronLeft className="h-4 w-4 mr-1" />
                            {t('common.back', 'Back')}
                        </Button>
                        <Button
                            type="button"
                            variant="default"
                            size="sm"
                            className="h-8"
                            onClick={handleConfirmConfig}
                            disabled={adding || !validation.ok}
                        >
                            {t('desk.add_source_confirm', 'Add source')}
                        </Button>
                    </DialogFooter>
                )}
            </DialogContent>
        </Dialog>
    );
}