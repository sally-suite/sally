import React, { useContext, useEffect, useRef, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from 'chat-list/components/ui/popover';
import { Button } from 'chat-list/components/ui/button';
import { ChevronDown, RefreshCw, SlidersHorizontal, X, Star } from 'lucide-react';
import { Badge } from '../ui/badge';
import { cn } from 'chat-list/lib/utils';
import { useSettingsStore } from 'chat-list/store/chat-core/settings-store';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { useUserStore } from 'chat-list/store/user-core/user-store';
import gptApi from '@api/gpt';

import {
    getCurrentModelConfigId,
    getModelConfig,
    setCurrentModelConfigId,
    setModelConfig,
    setProvider as setLocalProvider,

} from 'chat-list/local/local';
import { useTranslation } from 'react-i18next';
import Loading from '../loading';
import Tooltip from '../tooltip';
import ModelConfig from 'chat-list/components/model-config';
import { UserContext } from 'chat-list/store/userContext';
import { getModelListIcon } from 'chat-list/config/model';
import { getActiveBackendScope } from 'chat-list/service/backend-scope';
import { getRemoteSources, getRemoteBaseUrl } from 'chat-list/local/remote';
interface Pricing {
    prompt: number;
    completion: number;
    image: string;
    request: string;
}

interface Model {
    id: string;
    name: string;
    context_length?: number;
    pricing?: Pricing;
    needCredits?: string[];
    credits?: number;
    version?: string;
    provider?: string;
    baseUrl?: string;
    sourceId?: string;
    sourceLabel?: string;
}

/**
 * Full model identity `source_provider_model`. Names and ids repeat across
 * sources (e.g. the same model served by two enterprise servers) — selection
 * highlight and restore must compare the whole ref, not just name/id.
 */
function modelRefKey(m: { sourceId?: string; provider?: string; id: string }): string {
    return `${m.sourceId || 'local'}_${m.provider || ''}_${m.id}`;
}


/** Id of the enterprise source the remote data-plane is currently pointed at. */
const getDefaultRemoteSourceId = (): string => {
    const base = getRemoteBaseUrl();
    if (!base) return '';
    const match = getRemoteSources().find((s) => s.kind === 'enterprise' && s.baseUrl === base);
    return match?.id || '';
};

/**
 * Grey-out rule: while a REMOTE project is active, only models of that
 * project's OWN source are usable — the run request (and the tool execution
 * inside it) lands on the project's server, which cannot serve local or
 * other-enterprise models. Local projects can use every source.
 *
 * `activeSourceId` = the active project's sourceId; '' (unknown) degrades to
 * the legacy default-source rule, and a missing source disables nothing.
 */
const isModelDisabled = (item: Model, activeSourceId: string): boolean => {
    if (getActiveBackendScope().kind !== 'remote') return false;
    if (!activeSourceId) return false;
    return (item.sourceId || 'local') !== activeSourceId;
};



const ModelSelector = ({ className = '' }: { type?: 'chat' | 'vision', className?: string }) => {
    const { t } = useTranslation('base');

    const [open, setOpen] = useState(false);
    const [configOpen, setConfigOpen] = useState(false);
    const [selectedModel, setSelectedModel] = useState<Model | null>(null);
    const [loading, setLoading] = useState(false);
    const [models, setModels] = useState<Model[]>([]);

    const model = useSettingsStore((s) => s.model);
    const setModel = useSettingsStore((s) => s.setModel);
    const setProvider = useSettingsStore((s) => s.setProvider);
    const user = useUserStore((s) => s.user);
    const currentProject = useProjectStore((s) => s.currentProject);

    // The active project's own source drives the grey-out; a legacy remote
    // project without sourceId falls back to the default-source cache.
    const projectSourceId =
        currentProject?.backend === 'remote'
            ? (currentProject.sourceId || getDefaultRemoteSourceId())
            : '';

    const handleModelSelect = async (sel: any) => {
        if (isModelDisabled(sel, projectSourceId)) return;
        setSelectedModel(sel);
        setModel(sel.id);
        setProvider(sel.provider);
        // message.desk.ts 构建请求时从 localStorage 读 provider，必须同步落盘
        await setLocalProvider(sel.provider);
        const id = modelRefKey(sel);
        await setCurrentModelConfigId(id);

        await setModelConfig(id, {
            provider: sel.provider,
            model: sel.id,
            apiKey: '',
            baseUrl: sel.baseUrl || '',
            custom: true,
            sourceId: sel.sourceId || 'local',
        });

        setOpen(false);
    };

    const renderModelList = (item: any) => {
        const currentVersion = user?.version || '';
        const needCredits = item.needCredits?.includes(currentVersion);
        const isSallyProvider = item.provider === 'sally' && item.sourceId === 'sally';
        const disabled = isModelDisabled(item, projectSourceId);
        const listIcon = getModelListIcon(item.id, item.provider);
        const isSelected = !!selectedModel && modelRefKey(selectedModel) === modelRefKey(item);
        // Local models come from the desk server with a hard-coded Chinese
        // sourceLabel; translate the local source instead of rendering it raw.
        const sourceBadge = (item.sourceId === 'local' || !item.sourceId)
            ? t('desk.project_section_local', 'Local')
            : (item.sourceLabel || item.provider);

        return (
            <div key={modelRefKey(item)}
                className={cn("cursor-pointer transition-all duration-200 hover:bg-primary/10 px-3 py-2 border-b border-slate-100 dark:border-border last:border-b-0",
                    isSelected
                        ? 'bg-primary/10 dark:bg-primary/15'
                        : 'bg-white dark:bg-secondary',
                    disabled && 'opacity-50 cursor-not-allowed hover:bg-transparent'
                )}
                onClick={() => handleModelSelect(item)}
            >
                <div className="flex flex-row items-center font-bold text-sm select-none justify-between">
                    <span className='flex-1 flex flex-row items-center overflow-hidden'>
                        {
                            listIcon && (
                                <img
                                    src={listIcon}
                                    alt=""
                                    className="h-4 w-4 mr-1.5 shrink-0"
                                />
                            )
                        }
                        <span className="truncate" title={item.name || item.model}>
                            {item.name || item.model}
                        </span>
                        {
                            isSallyProvider && needCredits && (
                                <span className="flex flex-row items-center ml-2 text-xs font-normal">
                                    {item.credits} <Star height={14} width={14} className="ml-0.5" />
                                </span>
                            )
                        }
                        {
                            isSallyProvider && !needCredits && (
                                <Badge variant="outline" className="ml-2 text-xs font-normal dark:border-gray-600 dark:text-foreground">
                                    Unlimited
                                </Badge>
                            )
                        }
                    </span>
                    <Badge variant="outline" className={cn("ml-2 dark:border-gray-600 dark:text-foreground", disabled && 'opacity-60')}>
                        {sourceBadge}
                    </Badge>
                </div>
            </div>
        )

    };

    const getUserModels = async (refresh?: boolean) => {
        return gptApi.getModels({
            useLocalScope: true,
            ...(refresh ? { readCache: false } : {}),
        });
    };

    const getCustomModels = async (refresh?: boolean) => {
        try {
            const options = await getUserModels(refresh);
            const mods: Model[] = [];
            for (let i = 0; i < options.length; i++) {
                const item = options[i];
                mods.push({
                    id: item.id,
                    name: item.name || item.model,
                    provider: item.provider || '',
                    baseUrl: item.baseUrl,
                    needCredits: item.needCredits || [],
                    credits: item.credits || 0,
                    version: item.version || '',
                    sourceId: item.sourceId || 'local',
                    sourceLabel: item.sourceLabel || '',
                });
            }
            return mods;
        } catch (e) {
            return [];
        }

    }


    const onClose = () => {
        setOpen(false);
    }

    const reloadModels = async (opts?: { hard?: boolean; showSpinner?: boolean }) => {
        if (opts?.showSpinner) setLoading(true);
        try {
            const list = await getCustomModels(!!opts?.hard);
            setModels(list);
            return list;
        } finally {
            if (opts?.showSpinner) setLoading(false);
        }
    };

    // Model catalog is aggregated on desk (useLocalScope); grey-out uses currentProject at render time.
    const userLoading = useContext(UserContext)?.loading;

    const init = async () => {
        const list = (await reloadModels()) || [];
        // setModelList(list);
        if (list.length > 0) {
            // Prefer models enabled for the active project's source; remote
            // projects grey out models of other sources.
            const pool = list.filter((m) => !isModelDisabled(m, projectSourceId));
            const candidates = pool.length > 0 ? pool : list;
            let mod;
            // Restore by full ref from the persisted model config — ids repeat
            // across sources and matching on id alone would silently switch
            // the selection to another source's model. getModelConfig (not
            // getCurrentModelConfig) — the latter throws for desk models that
            // legitimately have no api key.
            const currentId = await getCurrentModelConfigId();
            const currentConfig = currentId ? await getModelConfig(currentId) : null;
            if (currentConfig?.model) {
                const wanted = modelRefKey({
                    sourceId: currentConfig.sourceId,
                    provider: currentConfig.provider,
                    id: currentConfig.model,
                });
                mod = candidates.find((m) => modelRefKey(m) === wanted);
            }
            if (!mod && model) {
                mod = candidates.find(m => m.id === model) || candidates.find(m => m.name === model);
            }
            if (!mod) {
                mod = candidates[0];
            }
            setModel(mod.id);
            setSelectedModel(mod);
            setProvider(mod.provider);
            // 同步落盘，保证刷新后 message.desk.ts 仍能读到 provider
            await setLocalProvider(mod.provider);

            const id = modelRefKey(mod);
            await setCurrentModelConfigId(id);

            await setModelConfig(id, {
                provider: mod.provider,
                model: mod.id,
                apiKey: '',
                baseUrl: mod.baseUrl || '',
                custom: true,
                sourceId: mod.sourceId || 'local',
            });
        }
        modelsLoadedOnceRef.current = true;
    }

    const modelInitStartedRef = useRef(false);
    const modelsLoadedOnceRef = useRef(false);
    useEffect(() => {
        if (!user?.isAuthenticated) {
            modelInitStartedRef.current = false;
            modelsLoadedOnceRef.current = false;
            return;
        }
        if (userLoading) return;
        if (modelInitStartedRef.current) return;
        modelInitStartedRef.current = true;
        void init();
    }, [user?.isAuthenticated, userLoading]);

    // Remote source changes clear read cache; soft-refresh only after first init completes.
    useEffect(() => {
        const onSourcesChanged = () => {
            if (!user?.isAuthenticated || userLoading || !modelsLoadedOnceRef.current) return;
            void reloadModels();
        };
        window.addEventListener('remote_sources_changed', onSourcesChanged);
        return () => window.removeEventListener('remote_sources_changed', onSourcesChanged);
    }, [user?.isAuthenticated, userLoading]);

    return (
        <div className="w-full max-w-md">
            <ModelConfig hideTrigger open={configOpen} onOpenChange={setConfigOpen} />
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild >
                    <Button variant="ghost" className={cn("flex items-center justify-start h-6 px-2 min-w-[90px] max-w-[150px] rounded-full", className)}>
                        <Tooltip tip={model} className='flex-1'>
                            <span className="truncate text-left">
                                {selectedModel ? selectedModel.name : "Select a model"}
                            </span>
                        </Tooltip>
                        <ChevronDown
                            className={cn(
                                "ml-1 h-4 w-4 shrink-0 opacity-50 transition-transform duration-200 ease-in-out ",
                                open ? "rotate-180" : ""
                            )} />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-full p-0 relative shadow-xl dark:shadow-2xl dark:shadow-black/50 dark:bg-card dark:border-gray-700" align="center" collisionPadding={12}>
                    <div className="flex flex-col max-h-[40vh] min-h-[160px] w-[300px] pb-2 dark:text-gray-100">
                        <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100 dark:border-border">
                            <h2 className="text-sm font-semibold dark:text-gray-100">Model</h2>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6 rounded-full"
                                    onClick={() => void reloadModels({ hard: true, showSpinner: true })}
                                >
                                    <RefreshCw className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6 rounded-full"
                                    title={t('common.model_configuration', 'Model configuration')}
                                    aria-label={t('common.model_configuration', 'Model configuration')}
                                    onClick={() => {
                                        setOpen(false);
                                        setConfigOpen(true);
                                    }}
                                >
                                    <SlidersHorizontal className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6 rounded-full"
                                    onClick={onClose}
                                >
                                    <X className="h-3.5 w-3.5" />
                                </Button>
                            </div>
                        </div>
                        {
                            loading && (
                                <div className='flex justify-center items-center py-20'>
                                    <Loading className='h-auto' />
                                </div>
                            )
                        }

                        {
                            (!loading && models.length === 0) && (
                                <div className='flex justify-center items-center'>
                                    <span className='text-sm text-gray-500 dark:text-muted-foreground'>No models found</span>
                                </div>
                            )
                        }
                        {
                            (!loading && models.length > 0) && (
                                <div className="pt-0 flex-1 overflow-auto pb-2">
                                    {models.map((model) => (
                                        renderModelList(model)
                                    ))}
                                </div>
                            )
                        }
                    </div>
                </PopoverContent>
            </Popover>
        </div >
    );
};

export default ModelSelector;