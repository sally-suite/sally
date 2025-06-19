import React, { useCallback, useEffect, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from 'chat-list/components/ui/popover';
import { Input } from 'chat-list/components/ui/input';
import { Button } from 'chat-list/components/ui/button';
import { ChevronDown, Edit3, Search, Settings, Trash2, X, XCircle } from 'lucide-react';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from 'chat-list/components/ui/select';
import VISION_MODEL_LIST, { MODEL_LIST } from 'chat-list/config/llm';
import { IProvider, ModelIcon, ModelTip, Providers } from 'chat-list/config/model';
import { Badge } from '../ui/badge';
import { cn } from 'chat-list/lib/utils';
import useChatState from 'chat-list/hook/useChatState';
import { models as getModels } from 'chat-list/service/open-ai';
import gptApi from '@api/gpt';

import {
    setCurrentModelConfigId,
    setModelConfig,
    setApiKey as setProviderApiKey,
    setBaseUrl as setProviderBaseUrl,
    getApiKey as getProviderApiKey,
    getBaseUrl as getProviderBaseUrl,
    getModel,
    getModelConfig,
} from 'chat-list/local/local';
import { useTranslation } from 'react-i18next';
import { debounce, formatCurrency, formatNumber, memoize } from 'chat-list/utils';
import Loading from '../loading';
import AlertLocal from 'chat-list/components/alert-local'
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

const Tags = [
    'Free',
    'GPT',
    'Claude',
    'Gemini',
    'Deepseek',
]

const getModelWithCache = memoize(async (baseUrl: string, apiKey: string) => {
    return getModels(baseUrl, apiKey);
});

const ModelSelector = ({ type = 'chat', className = '' }: { type?: 'chat' | 'vision', className?: string }) => {
    const { t } = useTranslation('base');

    const [open, setOpen] = useState(false);
    const [selectedProvider, setSelectedProvider] = useState('sally');
    const [selectedModel, setSelectedModel] = useState(null);
    const [apiKey, setApiKey] = useState('');
    const [baseUrl, setBaseUrl] = useState('');
    const [modelName, setModelName] = useState('');
    const [showSetting, setShowSetting] = useState(true);
    const [currentProvider, setCurrentProvider] = useState<IProvider>(null);
    const [loading, setLoading] = useState(false);
    const [models, setModels] = useState<Model[]>([]);
    const [modelList, setModelList] = useState([]);

    const { model, provider, setModel, setProvider } = useChatState();

    const getModelsByProvider = async (provider: string) => {
        return await getCustomModels();
    }

    const handleModelSelect = async (model: any) => {
        setSelectedModel(model.name);
        setModel(model.name);
        setProvider(selectedProvider);
        const id = `${selectedProvider}_${model.id}`;
        await setCurrentModelConfigId(id);

        const apiKey = await getProviderApiKey(selectedProvider);
        const baseUrl = await getProviderBaseUrl(selectedProvider);
        await setModelConfig(id, {
            provider: selectedProvider == 'sally' ? '' : selectedProvider,
            model: model.name,
            apiKey: apiKey,
            baseUrl: baseUrl,
            custom: selectedProvider == 'sally' ? false : true
        });

        setOpen(false);
    };

    const renderModelList = (item: any) => {
        return (
            <div key={item.id}
                className={cn(
                    "h-auto cursor-pointer hover:bg-gray-100 p-1 rounded-md select-none",
                    selectedModel === item.name && "bg-gray-100"
                )}
                onClick={() => handleModelSelect(item)}
            >
                <div className="flex flex-row items-center px-2 font-bold text-sm select-none  justify-start">
                    <span className='flex-1 flex flex-row items-center'>
                        {
                            selectedProvider == 'sally' && ModelIcon[item.id] && (
                                <img src={ModelIcon[item.id]} alt="" className="h-4 w-4 mr-1 shrink-0" />
                            )
                        }

                        {item.name || item.model}
                        {
                            item.provider === 'custom' && !item.apiKey && (
                                <Badge variant="outline" className=" border-red-500 ml-2">
                                    No API Key
                                </Badge>
                            )
                        }
                    </span>
                    {
                        currentProvider?.id == 'custom' && (
                            <div className='flex flex-row items-center space-x-1'>
                                <span
                                    className='w-5 h-5 flex flex-row items-center justify-center text-gray-400 hover:text-gray-500 cursor-pointer'
                                    onClick={onEditModel.bind(null, item.id)}
                                >
                                    <Edit3 height={18} width={18} className="ml-auto" />
                                </span>
                                <span
                                    className='w-5 h-5 flex flex-row items-center justify-center text-gray-400 hover:text-gray-500 cursor-pointer'
                                    onClick={onDeleteModel.bind(null, item.id)}
                                >
                                    <Trash2 height={18} width={18} className="ml-auto" />
                                </span>
                            </div>

                        )
                    }
                    {
                        selectedProvider == 'sally' && ModelTip?.[item.id] && ModelTip?.[item.id].length > 0 && (
                            <div className="flex flex-row items-center space-x-1 px-1 mt-1 pl-7">
                                {
                                    (ModelTip?.[item.id] || []).map((label: string) => {
                                        return (
                                            <Badge key={label} variant="outline">
                                                {label}
                                            </Badge>

                                        );
                                    })
                                }
                            </div>
                        )
                    }
                </div>
                {
                    item.context_length && item.pricing && (
                        <div className='flex flex-row items-center space-x-2  font-normal'>
                            <Badge variant='outline' >
                                {formatNumber(item.context_length)}
                            </Badge>
                            <Badge variant='outline' >
                                {formatCurrency(item.pricing.prompt * 1000000)}-{formatCurrency(item.pricing.completion * 1000000)}/M
                            </Badge>
                        </div>
                    )
                }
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
    const loadCustomModel = async () => {
        try {
            setLoading(true);
            const list = await getModelsByProvider('custom');
            setModelList(list);
            setModels(list);
            setLoading(false);
        } catch (e) {
            setLoading(false);
        }

    }

    const onDeleteModel = async (id: string, e: React.MouseEvent<HTMLSpanElement>) => {
        e.stopPropagation();
        await gptApi.removeModel(id);
        await loadCustomModel();
    }

    const onEditModel = async (id: string, e: React.MouseEvent<HTMLSpanElement>) => {
        e.stopPropagation();
        const model = modelList.find(p => p.id == id);
        if (model) {
            setShowSetting(true);
            setModelName(model.name);
            setBaseUrl(model.baseUrl);
            // setApiKey(model.apiKey);
            const config = await getModelConfig(`${model.provider}_${model.id}`);
            if (config) {
                setApiKey(config.apiKey);
            } else {
                setApiKey('');
            }
        }
    }

    const onClose = () => {
        setOpen(false);
    }


    const init = async () => {
        const list = await getModelsByProvider(provider);
        setModels(list);
        setModelList(list);
        if (list.length > 0) {
            setModel(list[0].name);
            setSelectedModel(list[0].name);
            setSelectedProvider('sally');
            setCurrentProvider(null);
        }
    }

    useEffect(() => {
        init();
    }, [])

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
                        <h3 className='relative px-0 font-semibold text-lg'>
                            Model
                            <X className='absolute w-4 h-4 text-gray-500 right-1 top-2 transform -translate-y-1/2 cursor-pointer' onClick={onClose}></X>
                        </h3>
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