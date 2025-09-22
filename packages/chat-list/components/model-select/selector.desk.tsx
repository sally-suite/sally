import React, { useEffect, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from 'chat-list/components/ui/popover';
import { Button } from 'chat-list/components/ui/button';
import { ChevronDown, RefreshCw, Settings, X } from 'lucide-react';
import { IProvider } from 'chat-list/config/model';
import { Badge } from '../ui/badge';
import { cn } from 'chat-list/lib/utils';
import useChatState from 'chat-list/hook/useChatState';
import { models as getModels } from 'chat-list/service/open-ai';
import gptApi from '@api/gpt';

import {
    setCurrentModelConfigId,
    setModelConfig,

} from 'chat-list/local/local';
import { useTranslation } from 'react-i18next';
import { memoize } from 'chat-list/utils';
import Loading from '../loading';
import Tooltip from '../tooltip';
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
}



const ModelSelector = ({ className = '' }: { type?: 'chat' | 'vision', className?: string }) => {
    const { t } = useTranslation('base');

    const [open, setOpen] = useState(false);
    const [selectedModel, setSelectedModel] = useState(null);
    const [loading, setLoading] = useState(false);
    const [models, setModels] = useState<Model[]>([]);

    const { model, provider, setModel, setProvider } = useChatState();

    const getModelsByProvider = async () => {
        return await getCustomModels();
    }

    const handleModelSelect = async (model: any) => {
        setSelectedModel(model.name);
        setModel(model.name);
        setProvider(model.provider);
        const id = `${model.provider}_${model.name}`;
        await setCurrentModelConfigId(id);

        await setModelConfig(id, {
            provider: model.provider,
            model: model.name,
            apiKey: 'apikey',
            baseUrl: model.baseUrl || '',
            custom: true
        });

        setOpen(false);
    };

    const renderModelList = (item: any) => {
        return (
            <div key={item.id}
                // className={cn(
                //     "h-auto cursor-pointer hover:bg-gray-100 p-1 rounded-md select-none",
                //     selectedModel === item.name && "bg-gray-100"
                // )}
                className={cn("cursor-pointer rounded-md border transition-all duration-200 hover:bg-blue-50 hover:border-blue-300 p-2",
                    selectedModel === item.name
                        ? 'bg-blue-50 border-blue-300 shadow-sm'
                        : 'bg-white border-gray-200',
                    item.disabled && 'opacity-50 cursor-not-allowed'
                )}
                onClick={() => handleModelSelect(item)}
            >
                <div className="flex flex-row items-center px-2 font-bold text-sm select-none  justify-between">
                    <span className='flex-1 flex flex-row items-center'>
                        {item.name || item.model}
                    </span>
                    <Badge variant="outline" className=" ml-2">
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
            const mods = [];
            for (let i = 0; i < options.length; i++) {
                const item = options[i];
                mods.push({
                    id: item.id,
                    name: item.model,
                    provider: item.provider,
                    baseUrl: item.baseUrl,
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
    }
    const init = async () => {
        const list = await getModelsByProvider();
        setModels(list);
        // setModelList(list);
        if (list.length > 0) {
            let mod;
            if (model) {
                mod = list.find(m => m.name === model);
            } else {
                mod = list[0];
            }
            setModel(mod.name);
            setSelectedModel(mod.name);
            setProvider(mod.provider);

            const id = `${mod.provider}_${mod.name}`;
            await setCurrentModelConfigId(id);

            await setModelConfig(id, {
                provider: mod.provider,
                model: mod.name,
                apiKey: 'apikey',
                baseUrl: mod.baseUrl || '',
                custom: true
            });
        }
    }

    useEffect(() => {
        init();
    }, [model])

    return (
        <div className="w-full max-w-md">
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild >
                    <Button variant="outline" className={cn("flex items-center justify-start h-6 px-2 min-w-[90px] max-w-[140px] rounded-full", className)}>
                        <Tooltip tip={model} className='flex-1'>
                            <span className="truncate text-left">
                                {selectedModel ? `${selectedModel}` : "Select a model"}
                            </span>
                        </Tooltip>
                        <ChevronDown
                            className={cn(
                                "ml-2 h-4 w-4 shrink-0 opacity-50 transition-transform duration-200 ease-in-out ",
                                open ? "rotate-180" : ""
                            )} />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-full p-2 relative shadow-xl" align="start">
                    <div className="flex flex-col space-y-2 min-h-[500px] max-h-[500px] w-[280px]">
                        <div className="flex items-center justify-between px-2 pb-2 border-b">
                            <h2 className="text-xl font-semibold">Model</h2>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 rounded-full"
                                    onClick={refresh}
                                >
                                    <RefreshCw className="h-4 w-4" />
                                </Button>
                                <a href="/admin/models" target='_blank'>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8 rounded-full"
                                    >
                                        <Settings className="h-4 w-4" />
                                    </Button>
                                </a>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 rounded-full"
                                    onClick={onClose}
                                >
                                    <X className="h-4 w-4" />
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
                                    <span className='text-sm text-gray-500'>No models found</span>
                                </div>
                            )
                        }
                        {
                            (!loading && models.length > 0) && (
                                <div className="pt-0 space-y-2 flex-1 overflow-auto">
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