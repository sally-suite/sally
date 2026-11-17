import React, { useContext, useEffect, useRef, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from 'chat-list/components/ui/popover';
import { Button } from 'chat-list/components/ui/button';
import { ChevronDown, RefreshCw, SlidersHorizontal, X, Star } from 'lucide-react';
import { Badge } from '../ui/badge';
import { cn } from 'chat-list/lib/utils';
import useChatState from 'chat-list/hook/useChatState';
import gptApi from '@api/gpt';

import {
    setCurrentModelConfigId,
    setModelConfig,

} from 'chat-list/local/local';
import { useTranslation } from 'react-i18next';
import Loading from '../loading';
import Tooltip from '../tooltip';
import ModelConfig from 'chat-list/components/model-config';
import { UserContext } from 'chat-list/store/userContext';
import { getModelListIcon } from 'chat-list/config/model';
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
}



const ModelSelector = ({ className = '' }: { type?: 'chat' | 'vision', className?: string }) => {
    const { t } = useTranslation('base');

    const [open, setOpen] = useState(false);
    const [configOpen, setConfigOpen] = useState(false);
    const [selectedModel, setSelectedModel] = useState(null);
    const [loading, setLoading] = useState(false);
    const [models, setModels] = useState<Model[]>([]);

    const { model, provider, setModel, setProvider, user } = useChatState();

    const getModelsByProvider = async () => {
        return await getCustomModels();
    };

    const handleModelSelect = async (sel: any) => {
        setSelectedModel(sel.name);
        setModel(sel.id);
        setProvider(sel.provider);
        const id = `${sel.provider}_${sel.id}`;
        await setCurrentModelConfigId(id);

        await setModelConfig(id, {
            provider: sel.provider,
            model: sel.id,
            apiKey: '',
            baseUrl: sel.baseUrl || '',
            custom: true
        });

        setOpen(false);
    };

    const renderModelList = (item: any) => {
        const currentVersion = user?.version || '';
        const needCredits = item.needCredits?.includes(currentVersion);
        const isSallyProvider = item.provider === 'sally';
        const listIcon = getModelListIcon(item.id, item.provider);

        return (
            <div key={item.id}
                className={cn("cursor-pointer transition-all duration-200 hover:bg-primary/10 px-3 py-2 border-b border-slate-100 dark:border-slate-700 last:border-b-0",
                    selectedModel === item.name
                        ? 'bg-primary/10 dark:bg-primary/15'
                        : 'bg-white dark:bg-gray-800',
                    item.disabled && 'opacity-50 cursor-not-allowed'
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
                                <Badge variant="outline" className="ml-2 text-xs font-normal dark:border-gray-600 dark:text-gray-300">
                                    Unlimited
                                </Badge>
                            )
                        }
                    </span>
                    <Badge variant="outline" className="ml-2 dark:border-gray-600 dark:text-gray-300">
                        {item.provider}
                    </Badge>
                </div>
            </div>
        )

    };

    const getUserModels = async () => {
        const list = await gptApi.getModels();
        return list;
    };

    const getCustomModels = async () => {
        try {
            const options = await getUserModels();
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

    const refresh = async () => {
        setLoading(true);
        const list = await getModelsByProvider();
        setModels(list);
        setLoading(false);
    };

    useEffect(() => {
        const onRemoteAuth = () => {
            void refresh();
        };
        window.addEventListener('backend_scope_changed', onRemoteAuth);
        return () => {
            window.removeEventListener('backend_scope_changed', onRemoteAuth);
        };
    }, []);

    // Enterprise login / logout flips `user.isRemoteAuthenticated` in the
    // UserContext — refresh the model list (no window events). Skip the first
    // run: models are loaded by init() on mount.
    const remoteAuthed = useContext(UserContext)?.user?.isRemoteAuthenticated;
    const remoteAuthedRef = useRef(remoteAuthed);
    useEffect(() => {
        if (remoteAuthedRef.current === remoteAuthed) return;
        remoteAuthedRef.current = remoteAuthed;
        void refresh();
    }, [remoteAuthed]);

    const init = async () => {
        const list = await getModelsByProvider();
        setModels(list);
        // setModelList(list);
        if (list.length > 0) {
            let mod;
            if (model) {
                mod = list.find(m => m.id === model) || list.find(m => m.name === model);
                if (!mod) {
                    mod = list[0];
                }
            } else {
                mod = list[0];
            }
            setModel(mod.id);
            setSelectedModel(mod.name);
            setProvider(mod.provider);

            const id = `${mod.provider}_${mod.id}`;
            await setCurrentModelConfigId(id);

            await setModelConfig(id, {
                provider: mod.provider,
                model: mod.id,
                apiKey: '',
                baseUrl: mod.baseUrl || '',
                custom: true
            });
        }
    }

    useEffect(() => {
        if (!user?.isAuthenticated) {
            return;
        }
        init();
    }, [model, user?.isAuthenticated])

    return (
        <div className="w-full max-w-md">
            <ModelConfig hideTrigger open={configOpen} onOpenChange={setConfigOpen} />
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild >
                    <Button variant="ghost" className={cn("flex items-center justify-start h-6 px-2 min-w-[90px] max-w-[150px] rounded-full", className)}>
                        <Tooltip tip={model} className='flex-1'>
                            <span className="truncate text-left">
                                {selectedModel ? `${selectedModel}` : "Select a model"}
                            </span>
                        </Tooltip>
                        <ChevronDown
                            className={cn(
                                "ml-1 h-4 w-4 shrink-0 opacity-50 transition-transform duration-200 ease-in-out ",
                                open ? "rotate-180" : ""
                            )} />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-full p-0 relative shadow-xl dark:shadow-2xl dark:shadow-black/50 dark:bg-gray-900 dark:border-gray-700" align="center" collisionPadding={12}>
                    <div className="flex flex-col max-h-[40vh] min-h-[160px] w-[300px] pb-2 dark:text-gray-100">
                        <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100 dark:border-slate-700">
                            <h2 className="text-sm font-semibold dark:text-gray-100">Model</h2>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6 rounded-full"
                                    onClick={refresh}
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
                                    <span className='text-sm text-gray-500 dark:text-gray-400'>No models found</span>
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