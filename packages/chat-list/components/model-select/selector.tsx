import React, { useCallback, useEffect, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from 'chat-list/components/ui/popover';
import { Input } from 'chat-list/components/ui/input';
import { Button } from 'chat-list/components/ui/button';
import { ChevronDown, Edit3, Search, Settings, Trash2 } from 'lucide-react';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from 'chat-list/components/ui/select';
import { MODEL_LIST } from 'chat-list/config/llm';
import { ModelIcon, ModelTip, Providers } from 'chat-list/config/model';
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


const getModelWithCache = memoize(async (baseUrl: string, apiKey: string) => {
    return getModels(baseUrl, apiKey);
});

const ModelSelector = () => {
    const { t } = useTranslation('base');

    const [open, setOpen] = useState(false);
    const [selectedProvider, setSelectedProvider] = useState('sally');
    const [selectedModel, setSelectedModel] = useState(null);
    const [apiKey, setApiKey] = useState('');
    const [baseUrl, setBaseUrl] = useState('');
    const [modelName, setModelName] = useState('');
    const [showSetting, setShowSetting] = useState(true);
    const [currentProvider, setCurrentProvider] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [models, setModels] = useState<Model[]>([]);
    const [modelList, setModelList] = useState([]);
    const [input, setInput] = useState('');

    const { model, provider, setModel, setProvider } = useChatState();


    const loadModel = async (provider: string) => {
        if (provider === 'sally') {
            const list = MODEL_LIST.map((item) => {
                return {
                    id: item.value,
                    name: item.value
                }
            });
            setModels(list);
            setModelList(list);
            return;
        } else if (provider == 'custom') {
            await loadCustomModel();
            return;
        }
        try {
            setLoading(true);
            const baseUrl = await getProviderBaseUrl(provider);
            const apiKey = await getProviderApiKey(provider);
            if (!apiKey) {
                setLoading(false);
                setModelList([]);
                setModels([]);
                return;
            }
            const list = await getModelWithCache(baseUrl, apiKey);
            const options = list.data.map((item: any) => {
                return {
                    id: item.id,
                    name: item.id,
                    context_length: item?.context_length,
                    pricing: item?.pricing

                };
            });
            setModelList(options);
            setModels(options);
            setLoading(false);
        } catch (e) {
            setLoading(false);
        }
    };

    const handleProviderChange = async (providerId: string) => {
        setSelectedProvider(providerId);
        const provider = Providers.find(p => p.id === providerId);
        setBaseUrl(provider.baseUrl || '');
        const apiKey = await getProviderApiKey(providerId);
        setApiKey(apiKey);
        setCurrentProvider(provider);

        if (apiKey) {
            setShowSetting(false);
        } else {
            setShowSetting(true);
        }
        await loadModel(providerId);
    };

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

    const onSaveSettings = async () => {

        await setProviderApiKey(selectedProvider, apiKey);
        await setProviderBaseUrl(selectedProvider, baseUrl);
        await loadModel(selectedProvider);
        //todo
        setShowSetting(false);

    }

    const renderModelList = (item: any) => {
        return (
            <div key={item.id}
                className={cn(
                    "h-auto cursor-pointer hover:bg-gray-100 p-1 rounded-md select-none",
                    selectedModel === item.name && "bg-gray-100"
                )}
                onClick={() => handleModelSelect(item)}
            >
                <div className="flex flex-row items-center px-2 font-bold text-sm select-none">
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
                </div>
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

    const search = useCallback(debounce(async (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        if (value) {
            const list = modelList.filter((item: any) => {
                return item.name.toLowerCase().includes(value.toLowerCase());
            })
            setModels(list);
        } else {
            setModels(modelList);
        }

    }, 1000), [modelList]);

    const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setInput(e.target.value);
        search(e);
    }

    const getUserModels = async () => {
        const list = await gptApi.getModels();
        return list;
    };

    const loadCustomModel = async () => {
        try {
            setLoading(true);
            const list = await getUserModels();
            const options = list.filter(p => p.provider == 'custom');
            const mods = [];
            for (let i = 0; i < options.length; i++) {
                const item = options[i];
                const apiKey = await getModelConfig(`${item.provider}_${item.id}`);
                mods.push({
                    id: item.id,
                    name: item.model,
                    provider: item.provider,
                    baseUrl: item.baseUrl,
                    apiKey
                });
            }
            setModelList(mods);
            setModels(mods);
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
        console.log(model)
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

    const onAddModel = async () => {
        await setProviderApiKey(selectedProvider, apiKey);
        await setProviderBaseUrl(selectedProvider, baseUrl);

        const result = await gptApi.addModel({
            provider: selectedProvider,
            baseUrl: baseUrl,
            model: modelName
        });
        await setModelConfig(`${selectedProvider}_${result.id}`, {
            id: result.id,
            apiKey: apiKey,
            baseUrl: baseUrl,
            model: modelName,
            provider: selectedProvider
        });
        await loadCustomModel();
        setShowSetting(false);
    }

    const renderAlert = () => {
        if (selectedProvider && selectedProvider !== 'sally') {
            return (
                // <p className=' text-sm p-1 mt-2'>
                //     <b>Notes:  </b>
                //     <ol className='ml-4 list-decimal'>
                //         <li>
                //             We do not store your API KEY and BASE URL on our server; they are kept in your local storage.
                //         </li>
                //         <li>
                //             We recommend using models from OpenRouter.
                //         </li>
                //     </ol>
                // </p>
                //        <Alert className=' relative items-start'>
                //        <AlertCircle className="h-5 w-5 shrink-0 " />
                //        <AlertDescription className='pr-5'>
                //            {t('common.history_alert')}
                //        </AlertDescription>
                //        <div className='absolute top-1 w-5 h-5 right-1 '>
                //            <XCircle onClick={closeTip} className=" absolute top-1 w-5 h-5 right-1 opacity-50 text-gray-500 cursor-pointer" />
                //        </div>
                //    </Alert>
                <AlertLocal hideIcon={true} storeKey='sally-model-select-tip' description={t('common.apikey_tip')} />
            )
        }
        return null;
    }

    const init = async () => {

        const currentProvider = Providers.find(p => p.id === provider);
        setSelectedProvider(currentProvider?.id || 'sally');
        setCurrentProvider(currentProvider);
        loadModel(currentProvider?.id || 'sally');
        const model = await getModel();
        setSelectedModel(model);

        const apiKey = await getProviderApiKey(currentProvider?.id || 'sally');
        if (apiKey) {
            setShowSetting(false);
            setApiKey(apiKey);
            setBaseUrl(currentProvider?.baseUrl || '');
        }

    }

    useEffect(() => {
        init();
    }, [])

    return (
        <div className="w-full max-w-md">
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild >
                    <Button variant="outline" className="h-6 px-2 min-w-[90px] max-w-[130px] rounded-full">
                        <Tooltip tip={model}>
                            <span className="truncate">
                                {selectedModel ? `${selectedModel}` : "Select a model"}
                            </span>
                        </Tooltip>
                        <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-full p-2" align="start">
                    <div className="flex flex-col space-y-2 min-h-[400px] max-h-[440px] w-[280px]">
                        <div className=" flex flex-row items-center space-x-1">
                            <Select
                                value={selectedProvider}
                                onValueChange={handleProviderChange}

                            >
                                <SelectTrigger className='w-[120px]'>
                                    <SelectValue placeholder="Select provider" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectGroup>
                                        <SelectLabel>Provider</SelectLabel>
                                        {Providers.map((provider) => (
                                            <SelectItem key={provider.id} value={provider.id}>
                                                {provider.name}
                                            </SelectItem>
                                        ))}
                                    </SelectGroup>
                                </SelectContent>
                            </Select>
                            <div className='p-0 relative'>
                                <Search height={18} width={18} className=' absolute left-2 top-1/2 transform -translate-y-1/2' />
                                <Input className='w-full h-8 pl-8' value={input} placeholder={t('common.search', "Search")} onChange={onInputChange}></Input>
                            </div>
                            {
                                selectedProvider !== 'sally' && (
                                    <span className='cursor-pointer' onClick={() => setShowSetting(!showSetting)}>
                                        <Settings height={18} width={18} />
                                    </span>
                                )
                            }
                        </div>
                        {/* API Configuration */}
                        {
                            (selectedProvider === 'custom' && showSetting) && (
                                <div className='p-2 space-y-1'>
                                    <div className="space-y-1">
                                        <label className="text-sm font-medium">API Key</label>
                                        <Input
                                            placeholder="Enter your API Key"
                                            value={apiKey}
                                            onChange={(e) => setApiKey(e.target.value)}
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-sm font-medium">Base URL</label>
                                        <Input
                                            placeholder="Enter Base URL"
                                            value={baseUrl}
                                            onChange={(e) => setBaseUrl(e.target.value)}
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-sm font-medium">Model</label>
                                        <Input
                                            placeholder="Enter Model Name"
                                            value={modelName}
                                            onChange={(e) => setModelName(e.target.value)}
                                        />
                                    </div>
                                    <Button className='h-8' onClick={onAddModel}>
                                        <span className="truncate">
                                            {t('common.save', "Save")}
                                        </span>
                                    </Button>
                                    {renderAlert()}
                                </div>
                            )
                        }

                        {
                            ((selectedProvider !== 'sally' && selectedProvider !== 'custom' && currentProvider) && showSetting) && (
                                <div className=" space-y-2 p-2">
                                    <label className="text-sm font-medium">API Key</label>
                                    <Input
                                        placeholder={`Enter your ${currentProvider?.name} API Key`}
                                        value={apiKey}
                                        onChange={(e) => setApiKey(e.target.value)}
                                    />
                                    <p className="text-xs text-gray-500">Base URL: {currentProvider?.baseUrl}</p>
                                    <p className="text-xs text-gray-500">Get API KEY at: <a className='link' target='_blank' href={currentProvider?.siteUrl} rel="noreferrer">{currentProvider?.siteUrl}</a> </p>
                                    <Button className='h-8' onClick={onSaveSettings}>
                                        <span className="truncate">
                                            {t('common.save', "Save")}
                                        </span>
                                    </Button>
                                    {renderAlert()}
                                </div>
                            )
                        }


                        {/* Models List */}
                        {/* <div className='p-0 relative'>
                            <Search height={18} width={18} className=' absolute left-4 top-1/2 transform -translate-y-1/2' />
                            <Input className='w-full h-8 pl-8' placeholder={t('common.search', "Search")} onChange={onInputChange}></Input>
                        </div> */}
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