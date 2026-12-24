import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft } from 'lucide-react';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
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

type Step = 'catalog' | 'config' | 'confirm';

export default function AddProjectSourceDialog(props: AddProjectSourceDialogProps) {
    const { open, onOpenChange, onAdded } = props;
    const { t } = useTranslation(['base', 'zotero']);
    const currentProject = useProjectStore((s) => s.currentProject);
    const { projectRef, addPlugin } = useProjectSourcePlugins();
    const { showAlert } = useAlert();
    const build = detectBuild();

    const [step, setStep] = useState<Step>('catalog');
    const [selectedTypeId, setSelectedTypeId] = useState<string | null>(null);
    const [pendingTypeId, setPendingTypeId] = useState<string | null>(null);
    const [draftConfig, setDraftConfig] = useState<Record<string, unknown>>({});
    const [adding, setAdding] = useState(false);

    const resetFlow = useCallback(() => {
        setStep('catalog');
        setSelectedTypeId(null);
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

    const activeTypeId = pendingTypeId || selectedTypeId;
    const pendingPlugin = activeTypeId ? getProjectSourcePlugin(activeTypeId) : undefined;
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

    const goToConfigOrConfirm = useCallback((typeId: string) => {
        const plugin = getProjectSourcePlugin(typeId);
        setPendingTypeId(typeId);
        setDraftConfig({});
        if (plugin?.ConfigPanel && currentProject) {
            setStep('config');
        } else {
            setStep('confirm');
        }
    }, [currentProject]);

    const handleCatalogContinue = () => {
        if (!selectedTypeId) return;
        goToConfigOrConfirm(selectedTypeId);
    };

    const handleConfigContinue = () => {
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
        setStep('confirm');
    };

    const handleConfirmAdd = () => {
        if (!pendingTypeId) return;
        void finishAdd(pendingTypeId, Object.keys(draftConfig).length ? draftConfig : undefined);
    };

    const pendingLabel = pendingPlugin
        ? t(pendingPlugin.meta.labelKey, pendingPlugin.meta.typeId)
        : '';

    const pendingDescription = pendingPlugin
        ? t(pendingPlugin.meta.descriptionKey, '')
        : '';

    const stepTitle = (() => {
        if (step === 'catalog') return t('desk.add_project_source', 'Add source');
        if (step === 'config') {
            return t('desk.add_project_source_configure', 'Configure {{name}}', { name: pendingLabel });
        }
        return t('desk.add_project_source_confirm_title', 'Add {{name}}?', { name: pendingLabel });
    })();

    const stepDescription = (() => {
        if (step === 'catalog') {
            return t('desk.add_project_source_desc', 'Choose a source, then confirm to add it. Files are always available.');
        }
        if (step === 'config') {
            return t('desk.add_project_source_configure_desc', 'Complete setup, then continue to confirm.');
        }
        return t('desk.add_project_source_confirm_desc', 'This will add the source to the current project.');
    })();

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{stepTitle}</DialogTitle>
                    <DialogDescription>{stepDescription}</DialogDescription>
                </DialogHeader>

                {step === 'catalog' && (
                    <div className="flex flex-col gap-1 py-1 max-h-[min(60vh,360px)] overflow-y-auto">
                        {catalog.length === 0 ? (
                            <p className="text-sm text-muted-foreground px-1 py-4 text-center">
                                {t('desk.no_sources_available', 'No additional sources available for this project.')}
                            </p>
                        ) : catalog.map((plugin) => {
                            const Icon = plugin.meta.icon;
                            const selected = selectedTypeId === plugin.meta.typeId;
                            const label = t(plugin.meta.labelKey, plugin.meta.typeId);
                            const desc = t(plugin.meta.descriptionKey, '');
                            return (
                                <button
                                    key={plugin.meta.typeId}
                                    type="button"
                                    onClick={() => setSelectedTypeId(plugin.meta.typeId)}
                                    className={cn(
                                        'flex w-full gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors',
                                        selected
                                            ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                                            : 'border-transparent hover:bg-gray-100 dark:hover:bg-accent',
                                    )}
                                >
                                    <Icon className={cn('h-5 w-5 shrink-0 mt-0.5', selected ? 'text-primary' : 'text-muted-foreground')} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-sm font-medium text-foreground">{label}</span>
                                        {desc ? (
                                            <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{desc}</span>
                                        ) : null}
                                    </span>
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

                {step === 'confirm' && pendingPlugin && (
                    <div className="flex gap-3 rounded-lg border bg-muted/30 px-3 py-3">
                        <pendingPlugin.meta.icon className="h-8 w-8 shrink-0 text-primary" />
                        <div className="min-w-0">
                            <p className="text-sm font-semibold">{pendingLabel}</p>
                            {pendingDescription ? (
                                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{pendingDescription}</p>
                            ) : null}
                        </div>
                    </div>
                )}

                {step === 'catalog' && catalog.length > 0 && (
                    <DialogFooter className="flex-row gap-2 sm:justify-end">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8"
                            onClick={() => handleOpenChange(false)}
                        >
                            {t('common.cancel', 'Cancel')}
                        </Button>
                        <Button
                            type="button"
                            variant="default"
                            size="sm"
                            className="h-8"
                            onClick={handleCatalogContinue}
                            disabled={!selectedTypeId}
                        >
                            {t('common.continue', 'Continue')}
                        </Button>
                    </DialogFooter>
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
                            onClick={handleConfigContinue}
                            disabled={adding || !validation.ok}
                        >
                            {t('common.continue', 'Continue')}
                        </Button>
                    </DialogFooter>
                )}

                {step === 'confirm' && (
                    <DialogFooter className="flex-row gap-2 sm:justify-between">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8"
                            onClick={() => {
                                if (pendingPlugin?.ConfigPanel) {
                                    setStep('config');
                                } else {
                                    setStep('catalog');
                                    setPendingTypeId(null);
                                }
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
                            onClick={handleConfirmAdd}
                            disabled={adding}
                        >
                            {adding
                                ? t('common.adding', 'Adding…')
                                : t('desk.add_source_confirm', 'Add source')}
                        </Button>
                    </DialogFooter>
                )}
            </DialogContent>
        </Dialog>
    );
}