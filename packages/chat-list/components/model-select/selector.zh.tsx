import React, { useCallback, useEffect, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from 'chat-list/components/ui/popover';
import { Input } from 'chat-list/components/ui/input';
import { Button } from 'chat-list/components/ui/button';

import { ChevronDown, Edit3, Search, Settings, SlidersHorizontal, Star, Trash2, X, XCircle } from 'lucide-react';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from 'chat-list/components/ui/select';
import { DEFAULT_MODEL } from 'chat-list/config/llm';
import { IProvider, ModelIcon, ModelTip, Providers, getModelIcon } from 'chat-list/config/model';
import { Badge } from '../ui/badge';
import { cn } from 'chat-list/lib/utils';
import ModelConfig from 'chat-list/components/model-config';
import { useSettingsStore } from 'chat-list/store/chat-core/settings-store';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import useUserState from 'chat-list/hook/useUserState';
import { models as getModels } from 'chat-list/service/open-ai';
import gptApi from '@api/gpt';
import api from '@api/index';
// import vision from 'chat-list/assets/img/vision-48.png'
// import text from 'chat-list/assets/img/text-48.png'
// import image from 'chat-list/assets/img/image-48.png'

// import { toast } from "chat-list/components/ui/use-toast"

import {
    setCurrentModelConfigId,
    setModelConfig,
    setApiKey as setProviderApiKey,
    setBaseUrl as setProviderBaseUrl,
    getApiKey as getProviderApiKey,
    getBaseUrl as getProviderBaseUrl,
    getModel,
    getModelConfig,
    setProvider as setLocalProvider,
} from 'chat-list/local/local';
import { useTranslation } from 'react-i18next';
import { debounce, formatCurrency, formatNumber, memoize } from 'chat-list/utils';
import Loading from '../loading';
import AlertLocal from 'chat-list/components/alert-local'
import Tooltip from '../tooltip';
// import DotLoader from '../dot-loader';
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

const VersionSorts: { [x: string]: number } = {
    "trial": 0,
    "starter": 1,
    'lite': 2,
    "standard": 3,
    "pro": 4,
}

const getModelWithCache = memoize(async (baseUrl: string, apiKey: string) => {
    return getModels(baseUrl, apiKey);
});

// const getSallyModelWithCache = memoize(async () => {
//     return api.getProviderModels({ provider: 'sally' });
// });
let modelListCache: any[] = [];

const ModelSelector = ({ type = 'chat', className = '', defaultModel = '' }: { type?: 'chat' | 'vision', className?: string, defaultModel?: string }) => {
    const { t } = useTranslation('base');

    const [open, setOpen] = useState(false);
    const [configOpen, setConfigOpen] = useState(false);
    const [selectedProvider, setSelectedProvider] = useState('sally');
    const [selectedModel, setSelectedModel] = useState(null);
    const [apiKey, setApiKey] = useState('');
    const [baseUrl, setBaseUrl] = useState('');
    const [modelId, setModelId] = useState('');
    const [modelName, setModelName] = useState('');
    const [showSetting, setShowSetting] = useState(true);
    const [currentProvider, setCurrentProvider] = useState<IProvider>(null);
    const [loading, setLoading] = useState(false);
    const [models, setModels] = useState<Model[]>([]);
    const [modelList, setModelList] = useState([]);
    const [input, setInput] = useState('');

    const model = useSettingsStore((s) => s.model);
    const provider = useSettingsStore((s) => s.provider);
    const setModel = useSettingsStore((s) => s.setModel);
    const setProvider = useSettingsStore((s) => s.setProvider);
    const plugin = useAgentStore((s) => s.plugin);
    const { user, } = useUserState();
    const [currentVersion, setCurrentVersion] = useState('');
    // const [loadingQuota, setloadingQuota] = useState(false)

    const getModelsByProvider = async (provider: string): Promise<{ id: string, name: string }[]> => {
        if (!provider || provider == 'sally') {
            let mlist = modelListCache;
            if (!mlist?.length) {
                mlist = await api.getProviderModels({ provider: 'sally', from: 'cn' });
                modelListCache = mlist;
            }
            // let mlist = (type == 'chat' ? MODEL_LIST : VISION_MODEL_LIST);
            if (plugin.models && plugin.models.length > 0) {
                mlist = mlist.filter((p: any) => plugin.models.includes(p.id));
            } else {
                mlist = mlist.filter((p: any) => p.tags.includes(type))
            }

            const currentVersion = user?.version;
            const curSort = VersionSorts[currentVersion] || -1;
            const list = mlist.map((item: any) => {
                const modelVersion = item.version;
                const modelSort = VersionSorts[modelVersion];
                let version;
                if (modelSort <= curSort) {
                    version = currentVersion;
                } else {
                    version = modelVersion;
                }
                const disabled = version !== currentVersion;
                const needCredits = item.needCredits.includes(currentVersion);
                return {
                    id: item.id,
                    name: item.name,
                    version,
                    disabled,
                    credits: item.credits,
                    price: item.priceOutput / 2,
                    tags: item.tags,
                    needCredits
                }

            }).sort((a: any, b: any) => {
                if (a.disabled && !b.disabled) {
                    return 1;
                } else if (!a.disabled && b.disabled) {
                    return -1;
                } else if (!a.disabled && !b.disabled) {
                    return VersionSorts[b.version] - VersionSorts[a.version]
                } else {
                    return VersionSorts[a.version] - VersionSorts[b.version]
                }
            })
            return list;
        } else if (provider == 'custom') {
            return await getCustomModels();
        } else {
            const baseUrl = await getProviderBaseUrl(provider);
            const apiKey = await getProviderApiKey(provider);
            if (!apiKey) {
                return [];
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
            return options;
        }
    }

    const handleProviderChange = async (providerId: string) => {
        setLoading(true);
        try {
            setModelList([]);
            setModels([]);
            setSelectedProvider(providerId);
            const provider = Providers.find(p => p.id === providerId);
            setCurrentProvider(provider);

            if (provider.baseUrl) {
                setBaseUrl(provider.baseUrl || '');
                setProviderBaseUrl(providerId, provider.baseUrl || "");
            }

            const localApiKey = await getProviderApiKey(providerId);
            const apiKey = localApiKey || provider.apiKey;
            if (apiKey) {
                setApiKey(apiKey);
                setProviderApiKey(providerId, apiKey);
                setShowSetting(false);
            } else {
                setApiKey("");
                setShowSetting(true);
            }
            const list = await getModelsByProvider(providerId);
            setModelList(list);
            setModels(list);
            setLoading(false);
        } catch (error) {
            setLoading(false);
        }

    };

    const handleModelSelect = async (model: any) => {
        if (model.disabled) {
            return;
        }
        if (selectedProvider == 'custom') {
            setSelectedModel(model.name);
            setModel(model.name);
            setProvider(selectedProvider);
            // message.ts 无 params.provider 时从 localStorage 读，需同步落盘
            await setLocalProvider(selectedProvider);
            const id = `${selectedProvider}_${model.name}`;
            await setCurrentModelConfigId(id);

            await setModelConfig(id, {
                provider: selectedProvider,
                model: model.name,
                apiKey: model.apiKey,
                baseUrl: model.baseUrl,
                custom: true
            });

            setOpen(false);
        } else {
            setSelectedModel(model.id);
            setModel(model.id);
            setProvider(selectedProvider);
            // message.ts 无 params.provider 时从 localStorage 读，需同步落盘
            await setLocalProvider(selectedProvider);
            const id = `${selectedProvider}_${model.id}`;
            await setCurrentModelConfigId(id);

            const apiKey = await getProviderApiKey(selectedProvider);
            const baseUrl = await getProviderBaseUrl(selectedProvider);
            await setModelConfig(id, {
                provider: selectedProvider == 'sally' ? '' : selectedProvider,
                model: model.id,
                apiKey: apiKey,
                baseUrl: baseUrl,
                custom: selectedProvider == 'sally' ? false : true
            });

            setOpen(false);
        }


    };

    const onSaveSettings = async () => {
        try {
            setLoading(true);
            await setProviderApiKey(selectedProvider, apiKey);
            await setProviderBaseUrl(selectedProvider, baseUrl);
            const list = await getModelsByProvider(selectedProvider);
            setModelList(list);
            setModels(list);
            setShowSetting(false);
            setLoading(false);
        } catch (e) {
            setLoading(false);
            console.error("Error saving settings:", e);
        } finally {
            setLoading(false);
        }
    }

    const renderModelListForCustom = (item: any) => {
        return (
            <div key={item.id}
                className={cn("cursor-pointer rounded-md border transition-all duration-200 hover:bg-primary/5 dark:hover:bg-primary/10 hover:border-primary/30 dark:hover:border-primary/40 p-2",
                    selectedModel === item.name
                        ? 'bg-primary/10 dark:bg-primary/15 border-primary/50 dark:border-primary/60 shadow-sm'
                        : 'bg-white dark:bg-secondary border-gray-200 dark:border-gray-700',
                    item.disabled && 'opacity-50 cursor-not-allowed'
                )}
                onClick={() => handleModelSelect(item)}
            >
                <div className="flex flex-row items-center px-2 font-bold text-sm select-none  justify-start">
                    <span className='flex-1 flex flex-row items-center'>
                        {
                            selectedProvider == 'sally' && getModelIcon(item.id) && (
                                <img src={getModelIcon(item.id)} alt="" className="h-4 w-4 mr-1 shrink-0" />
                            )
                        }

                        {item.name || item.model}
                        {
                            item.provider === 'custom' && !item.apiKey && (
                                <Badge variant="outline" className=" border-red-500 ml-2 dark:border-red-400 dark:text-red-300">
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
                                            <Badge key={label} variant="outline" className="dark:border-gray-600 dark:text-foreground">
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
                            <Badge variant='outline' className="dark:border-gray-600 dark:text-foreground">
                                {formatNumber(item.context_length)}
                            </Badge>
                            <Badge variant='outline' className="dark:border-gray-600 dark:text-foreground">
                                {formatCurrency(item.pricing.prompt * 1000000)}-{formatCurrency(item.pricing.completion * 1000000)}/M
                            </Badge>
                        </div>
                    )
                }
            </div>
        )

    };

    const renderModelListForSally = (item: any) => {
        // 获取配额信息 - 你需要根据实际数据结构调整
        const quota = item.quota || null; // 假设配额信息在 item.quota 中
        //    quota,
        //     used,
        const totalQuota = quota ? quota.quota : 0;
        const usedQuota = quota ? quota.used : 0;
        const quotaPercentage = usedQuota >= totalQuota ? 100 : (usedQuota / totalQuota) * 100;

        // 配额状态颜色
        const getQuotaColor = (percentage: number) => {
            if (percentage > 70) return 'bg-green-500';
            if (percentage > 30) return 'bg-yellow-500';
            return 'bg-red-500';
        };

        const getQuotaStatus = (percentage: number) => {
            if (percentage > 70) return 'text-green-600';
            if (percentage > 30) return 'text-yellow-600';
            return 'text-red-600';
        };

        // const imgMap: any = {
        //     'text': text,
        //     'vision': vision,
        //     image: image
        // }

        return (
            <div key={item.id}
                // className={cn(
                //     "h-auto cursor-pointer hover:bg-gray-100 p-1 rounded-md select-none",
                //     selectedModel === item.name && "bg-gray-100"
                // )}

                className={cn("cursor-pointer rounded-md border transition-all duration-200 hover:bg-primary/5 dark:hover:bg-primary/10 hover:border-primary/30 dark:hover:border-primary/40 p-2",
                    selectedModel === item.id
                        ? 'bg-primary/10 dark:bg-primary/15 border-primary/50 dark:border-primary/60 shadow-sm'
                        : 'bg-white dark:bg-secondary border-gray-200 dark:border-gray-700',
                    item.disabled && 'opacity-50 cursor-not-allowed'
                )}
                onClick={() => handleModelSelect(item)}
            >
                <div className="flex flex-row items-center px-1 font-bold text-sm select-none justify-start">
                    <div className='flex-1 flex flex-row items-center space-x-1'>
                        {
                            selectedProvider == 'sally' && getModelIcon(item.id) && (
                                <img src={getModelIcon(item.id)} alt="" className="h-4 w-4 mr-1 shrink-0" />
                            )
                        }

                        <span>
                            {item.name || item.model}
                            {/* {!quota && (
                                <span className={cn("ml-2 text-xs font-normal")}>
                                    Unlimited
                                </span>
                            )} */}
                            {/* {
                                quota && (
                                    <span className={cn("ml-2 text-xs font-normal")}>
                                        {formatNumber(quota.quota)} / Month
                                    </span>
                                )
                            } */}

                        </span>
                        {/* {
                            item?.tags?.map((tag: string) => {
                                return (
                                    <img key={tag} src={imgMap[tag] as string} className="h-5 w-5 mr-1 shrink-0">

                                    </img>
                                )
                            })
                        } */}
                    </div>
                    {
                        (item.version && item.version !== currentVersion) && (
                            <div className="flex flex-row items-center">
                                <Badge variant="outline" className="text-xs font-normal dark:border-gray-600 dark:text-foreground">
                                    {item.version.toUpperCase()}
                                </Badge>
                            </div>
                        )
                    }
                    {
                        (item.version && item.version === currentVersion && item.needCredits) && (
                            <div className="flex flex-row items-center font-normal">
                                {item.credits} <Star height={16} width={16} className="ml-1" />
                            </div>
                        )
                    }
                    {
                        (item.version && item.version === currentVersion && !item.needCredits) && (
                            <div className="flex flex-row items-center">
                                <Badge variant="outline" className="text-xs font-normal dark:border-gray-600 dark:text-foreground">
                                    Unlimited
                                </Badge>
                            </div>
                        )
                    }
                </div>

                {/* 配额进度条 */}
                {/* {quota && totalQuota >= 0 && (
                    <div className="px-2 h-4 flex items-center space-x-2">
                        <div className="flex-1 bg-gray-200 rounded-full h-1">
                            <div
                                className={cn("h-1 rounded-full transition-all duration-300 bg-primary")}
                                style={{ width: `${quotaPercentage == 0 ? 1 : quotaPercentage}%` }}
                            ></div>
                        </div>
                        {
                            loadingQuota && (
                                <span className="text-xs text-gray-500 min-w-fit">
                                    <DotLoader width={3} />
                                </span>

                            )
                        }
                        {
                            !loadingQuota && (
                                <span className="text-xs text-gray-500 min-w-fit">
                                    {quotaPercentage.toFixed(0)}%
                                </span>
                            )
                        }
                    </div>
                )} */}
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
    const onClearInput = () => {
        setInput('');
        setModels(modelList);
    }

    const getUserModels = async () => {
        const list = await gptApi.getModels();
        return list;
    };

    const getCustomModels = async () => {
        try {
            const list = await getUserModels();
            const options = list.filter(p => p.provider == 'custom');
            const mods = [];
            for (let i = 0; i < options.length; i++) {
                const item = options[i];
                const config = await getModelConfig(`${item.provider}_${item.model}`);
                mods.push({
                    id: item.id,
                    name: item.model,
                    provider: item.provider,
                    baseUrl: item.baseUrl,
                    apiKey: config?.apiKey || ""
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
            setModelId(id);
            setShowSetting(true);
            setModelName(model.name);
            setBaseUrl(model.baseUrl);
            // setApiKey(model.apiKey);
            const config = await getModelConfig(`${model.provider}_${model.name}`);
            if (config) {
                setApiKey(config.apiKey);
            } else {
                setApiKey('');
            }
        }
    }

    const onAddModel = async () => {
        // await setProviderApiKey(selectedProvider, apiKey);
        // await setProviderBaseUrl(selectedProvider, baseUrl);

        const result = await gptApi.addModel({
            id: modelId || "",
            provider: selectedProvider,
            baseUrl: baseUrl,
            model: modelName
        });
        await setModelConfig(`${selectedProvider}_${result.model}`, {
            id: result.model,
            apiKey: apiKey,
            baseUrl: baseUrl,
            model: modelName,
            provider: selectedProvider
        });
        await loadCustomModel();
        setShowSetting(false);
    }
    const onClose = () => {
        setOpen(false);
    }
    const onTagClick = (value: any) => {
        setInput(value);
        const list = modelList.filter((item: any) => {
            return item.name.toLowerCase().includes(value.toLowerCase());
        })
        setModels(list);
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
        if (!user) {
            return;
        }
        const list = await getModelsByProvider(provider);
        setModels(list);
        setModelList(list);

        if (!provider || provider == 'sally') {
            const model = await getModel();
            if (plugin.models && plugin.models.length > 0) {
                setModel(plugin.models[0]);
                setSelectedModel(plugin.models[0]);
            } else if (defaultModel) {
                setModel(defaultModel);
                setSelectedModel(defaultModel);
            } else {
                if (list.findIndex(p => p.id == model) > -1) {
                    setModel(model);
                    setSelectedModel(model);
                } else {
                    setModel(DEFAULT_MODEL);
                    setSelectedModel(DEFAULT_MODEL);
                }
            }
            // setModel(model || defaultModel);
            // setSelectedModel(model || defaultModel);
            setSelectedProvider('sally');
            setCurrentProvider(null);
        } else {
            const model = await getModel();
            if (model) {
                setModel(model);
                setSelectedModel(model);
            } else {
                setModel(list[0].name);
                setSelectedModel(list[0].name);
            }

            setSelectedProvider(provider);
            const currentProvider = Providers.find(p => p.id === provider);
            setCurrentProvider(currentProvider);

            const apiKey = await getProviderApiKey(currentProvider?.id);
            if (apiKey) {
                setShowSetting(false);
                setApiKey(apiKey);
                setBaseUrl(currentProvider?.baseUrl || '');
            }
        }
    }
    // const initUsage = async () => {
    //     if (monthlyQuota) {
    //         const quota = monthlyQuota[model || defaultModel];
    //         if (quota) {
    //             const totalQuota = quota ? quota.quota : 0;
    //             const usedQuota = quota ? quota.used : 0;
    //             const quotaPercentage = usedQuota >= totalQuota ? 100 : (usedQuota / totalQuota) * 100;
    //             setCurrentModelUsage(quotaPercentage);
    //         }
    //     }
    // }
    const onOpenChange = async (open: boolean) => {
        setOpen(open);
        // if (open) {
        //     setloadingQuota(true);
        //     await updateMonthlyQuota();
        //     setloadingQuota(false);
        // }
    }
    useEffect(() => {
        init();
    }, [user, plugin])

    // useEffect(() => {
    //     initUsage();
    // }, [monthlyQuota, model])

    useEffect(() => {
        if (user?.version) {
            setCurrentVersion(user.version)
        }
    }, [user])

    return (
        <div className="w-full max-w-md">
            <ModelConfig hideTrigger open={configOpen} onOpenChange={setConfigOpen} />
            <Popover open={open} onOpenChange={onOpenChange}>
                <PopoverTrigger asChild >
                    <Button variant="outline" className={cn(
                        "flex items-center justify-start h-6 px-2 min-w-[90px] max-w-[140px] rounded-full relative overflow-hidden",
                        "",
                        className)}>
                        {/* <span
                            className="absolute left-0 top-0 h-full bg-primary/20 transition-all duration-300 opacity-50"
                            style={{ width: `${currentModelUsage}%` }} 
                        />
                        <span className="relative flex-1 z-10 flex flex-row items-center space-x-1">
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
                        </span> */}

                        <Tooltip tip={model} className='flex-1'>
                            <span className="truncate text-left">
                                {model ? `${model}` : "Select a model"}
                            </span>
                        </Tooltip>
                        <ChevronDown
                            className={cn(
                                "ml-2 h-4 w-4 shrink-0 opacity-50 transition-transform duration-200 ease-in-out ",
                                open ? "rotate-180" : ""
                            )} />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-full p-2 relative shadow-xl dark:shadow-2xl dark:shadow-black/50 dark:bg-card dark:border-gray-700" align="start">
                    <div className="flex flex-col space-y-2 min-h-[500px] max-h-[500px] w-[280px] dark:text-gray-100">
                        <h3 className='relative flex items-center gap-1 px-0 font-semibold text-lg dark:text-gray-100'>
                            <span>Model</span>
                            <button
                                type="button"
                                title={t('common.model_configuration', 'Model configuration')}
                                aria-label={t('common.model_configuration', 'Model configuration')}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-full font-normal text-gray-500 hover:bg-accent"
                                onClick={() => {
                                    setOpen(false);
                                    setConfigOpen(true);
                                }}
                            >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                            </button>
                            <X className='absolute w-4 h-4 text-gray-500 dark:text-muted-foreground right-1 top-2 transform -translate-y-1/2 cursor-pointer' onClick={onClose}></X>
                        </h3>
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
                                <Search height={18} width={18} className=' absolute left-2 top-1/2 transform -translate-y-1/2 text-gray-500 dark:text-muted-foreground' />
                                <Input className='w-full h-8 pl-8 dark:bg-secondary dark:border-gray-600 dark:text-gray-200 dark:placeholder:text-gray-400' autoComplete='off' value={input} placeholder={t('common.search', "Search")} onChange={onInputChange}></Input>
                                {
                                    input && (
                                        <XCircle className='absolute w-4 h-4 text-gray-500 dark:text-muted-foreground right-2 top-1/2 transform -translate-y-1/2 cursor-pointer' onClick={onClearInput}></XCircle>
                                    )
                                }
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
                                        <label className="text-sm font-medium dark:text-gray-200">API Key</label>
                                        <Input
                                            className="dark:bg-secondary dark:border-gray-600 dark:text-gray-200 dark:placeholder:text-gray-400"
                                            placeholder="Enter your API Key"
                                            value={apiKey}
                                            onChange={(e) => setApiKey(e.target.value)}
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-sm font-medium dark:text-gray-200">Base URL</label>
                                        <Input
                                            className="dark:bg-secondary dark:border-gray-600 dark:text-gray-200 dark:placeholder:text-gray-400"
                                            placeholder="Enter Base URL"
                                            value={baseUrl}
                                            onChange={(e) => setBaseUrl(e.target.value)}
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-sm font-medium dark:text-gray-200">Model</label>
                                        <Input
                                            className="dark:bg-secondary dark:border-gray-600 dark:text-gray-200 dark:placeholder:text-gray-400"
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
                                    <label className="text-sm font-medium dark:text-gray-200">API Key</label>
                                    <Input
                                        className="dark:bg-secondary dark:border-gray-600 dark:text-gray-200 dark:placeholder:text-gray-400"
                                        placeholder={`Enter your ${currentProvider?.name} API Key`}
                                        value={apiKey}
                                        onChange={(e) => setApiKey(e.target.value)}
                                    />
                                    <p className="text-xs text-gray-500 dark:text-muted-foreground">Base URL: {currentProvider?.baseUrl}</p>
                                    <p className="text-xs text-gray-500 dark:text-muted-foreground">Get API KEY at: <a className='link dark:text-blue-400' target='_blank' href={currentProvider?.siteUrl} rel="noreferrer">{currentProvider?.siteUrl}</a> </p>
                                    <Button disabled={loading} className='h-8 flex flex-row items-center' onClick={onSaveSettings}>
                                        {
                                            loading && <Loading className='h-4 w-4' />
                                        }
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
                            (!loading && selectedProvider !== 'sally') && (
                                <div className='px-0 flex flex-row flex-wrap gap-1 mt-0'>
                                    {
                                        Tags.map((tag) => {
                                            return (
                                                <Badge variant='outline'
                                                    key={tag}
                                                    className="cursor-pointer hover:bg-gray-100 dark:hover:bg-accent active:bg-gray-200 dark:active:bg-gray-600 dark:text-foreground dark:border-gray-600"
                                                    onClick={() => onTagClick(tag)}>
                                                    {tag}
                                                </Badge>
                                            )
                                        })
                                    }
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
                            (selectedProvider == 'sally' && !loading && models.length > 0) && (
                                <div className="pt-0 space-y-2 flex-1 overflow-auto">
                                    {models.map((model) => (
                                        renderModelListForSally(model)
                                    ))}
                                </div>
                            )
                        }
                        {
                            (selectedProvider != 'sally' && !loading && models.length > 0) && (
                                <div className="pt-0 space-y-2 flex-1 overflow-auto">
                                    {models.map((model) => (
                                        renderModelListForCustom(model)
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