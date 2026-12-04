import React, { useEffect, useState } from 'react';
import styles from './index.module.css';
import plugins from '../plugins'
// import useChromeStore from 'chat-list/hook/useChromeStore';
import Checkbox from '../checkbox';
import { useTranslation } from 'react-i18next';
import LanguageSwitch from '../language-switch'
import useDir from '../store/useDir';
import { Input } from 'chat-list/components/ui/input';
import { getApiConfig, getCurrentModelConfig, getCurrentModelConfigId, getModel, getProvider, setApiConfig, setCurrentModelConfigId, setLocalStore, setModel, setModelConfig, setProvider } from 'chat-list/local/local';
import DropdownMenu from '../dropdown-menu';
import { Button } from 'chat-list/components/ui/button';
import { Badge } from 'chat-list/components/ui/badge';
import { models as getModels } from 'chat-list/service/open-ai';

import gptApi from '@api/gpt'
import api from '@api/index'
import { formatCurrency, formatNumber } from 'chat-list/utils';
import Loading from 'chat-list/components/loading';
import { USER_SET_AI_MODEL_CONFIG } from 'chat-list/config/openai';
import { DEFAULT_MODEL } from 'chat-list/config/llm';
import { Providers } from 'chat-list/config/model';
import { ChevronDown } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';

export interface ISettingProps {
    disableSetting: { localDisable: boolean, globalDisable: boolean },
    list: { id: string, name: string }[]
    onClose: () => void;
    onChange: (list: { id: string, name: string }[]) => void;
    onDisableSetting: (disableSetting: { localDisable: boolean, globalDisable: boolean }) => void;
}

export default function Setting(props: ISettingProps) {
    const { list, onChange, disableSetting = { localDisable: false, globalDisable: false }, onDisableSetting, onClose } = props;
    const { t } = useTranslation('side')
    const { dir } = useDir();
    const [open, setOpen] = useState(false)
    const [models, setModels] = useState<{ value: string, text: string }[]>([])
    const [providers, setProviders] = useState<{ value: string, text: string }[]>([])
    const [allModels, setAllModels] = useState<{ value: string, text: string }[]>([])
    const [loading, setLoading] = useState(false);
    const [providerOpen, setProviderOpen] = useState(false);
    const [currentProvider, setCurrentProvider] = useState(null);
    const [setting, setSetting] = useState<{ id: string, model: string, provider: string, apiKey: string, baseUrl: string, custom?: boolean }>({
        id: '',
        provider: 'openrouter',
        model: '',
        baseUrl: 'https://openrouter.ai/api/v1',
        apiKey: ''
    })
    const [plgs, setPlgs] = useState([])
    const onCheckPlugins = (id: string) => {
        const checked = list.find(p => p.id === id) ? true : false;
        if (!checked) {
            onChange(list.concat({ id, name: plugins.find(item => item.id === id)?.name }));
        } else {
            onChange(list.filter(item => item.id !== id));

        }
    }

    const onCheckChange = (name: string) => {
        const v: any = { ...disableSetting };
        v[name] = !v[name];
        onDisableSetting?.(v);
    }

    const onValueChange = async (name: string, e: any) => {
        setSetting({ ...setting, [name]: e.target.value });
    }

    const onConfirm = async () => {
        setLocalStore(USER_SET_AI_MODEL_CONFIG, '')

        if (!setting.apiKey || !setting.model) {
            setModel(DEFAULT_MODEL);
            setProvider('');
            setCurrentModelConfigId(DEFAULT_MODEL)
            onClose?.();
            return;
        }

        // setApiConfig(setting.model, setting.apiKey, setting.baseUrl, setting.provider);


        const result = await gptApi.addModel({
            id: setting.id,
            model: setting.model,
            baseUrl: setting.baseUrl,
            provider: setting.provider
        }, { useLocalScope: true })
        setModel(setting.model);
        setProvider(setting.provider);
        setCurrentModelConfigId(result.id);
        setModelConfig(result.id, setting)
        onClose?.();
    }

    const onModelChange = (value: string) => {
        setSetting({ ...setting, model: value });
    }
    const onProviderChange = (value: string) => {
        const item = Providers.find(item => item.id === value)
        setSetting({ ...setting, provider: value, baseUrl: item.baseUrl });
        setCurrentProvider(item);
    }
    const loadModel = async () => {
        setModels([]);
        setLoading(true);
        const list = await getModels(setting.baseUrl, setting.apiKey);
        const options = list.data.map((item: any) => {
            return {
                value: item.id,
                text: item.id,
                context_length: item?.context_length,
                pricing: item?.pricing

            }
        })
        setModels(options)
        setAllModels(options)
        setLoading(false);
    }
    const loadProvider = async () => {
        const provs = Providers.map((item) => {
            return {
                value: item.id,
                text: item.name
            }
        });
        setProviders(provs);
    }
    const onModelInput = (e: any) => {
        const value = e.target.value;
        setSetting({ ...setting, model: value });
        const options = allModels.filter(item => item.text.includes(value))
        setModels(options)

    }

    const initKey = async () => {

        const config = await getCurrentModelConfig();
        const id = await getCurrentModelConfigId();
        currentProvider
        setSetting({
            ...setting,
            id: id || "",
            model: config.model,
            provider: config.provider,
            apiKey: config.apiKey,
            baseUrl: config.baseUrl
            // baseUrl: config.apiHost || 'https://openrouter.ai/api/v1'
        });
        const item = Providers.find(item => item.id === config.provider)
        setCurrentProvider(item);
    }
    useEffect(() => {
        const ps = list.map(item => {
            return plugins
                .find(item2 => item2.id === item.id)
        }).filter(item => item)
        setPlgs(ps);

    }, [list])

    useEffect(() => {
        initKey();
        // loadModel();
        loadProvider();
    }, [])

    return (
        <div dir={dir} className={styles.setting}>
            {/* <div className='mt-4'>
                <div className="text-base font-bold">
                    🛠️ {t('toolbar_setting')}
                </div>
                <div className={styles.toolbar}>
                    <Toolbar plugins={plgs} openSidePanel={null} />
                </div>
                <div className={styles.plugins}>
                    {
                        plugins.map((item, index) => {
                            const Icon = item.icon;
                            return (
                                <div key={index} className="flex flex-row items-center justify-center mx-1 cursor-pointer" onClick={onCheckPlugins.bind(null, item.id)}>
                                    <Checkbox checked={list.find(p => p.id === item.id) ? true : false} onChange={() => void 0} />
                                    <span onClickCapture={(e) => {
                                        e.stopPropagation();
                                        e.preventDefault();
                                        onCheckPlugins(item.id)
                                    }}>
                                        <Icon height={16} width={16} className=' flex-shrink-0' />
                                    </span>
                                    <span className='ml-1 text-sm whitespace-nowrap'>
                                        {t(item.id, item.name)}
                                    </span>
                                </div>
                            )
                        })
                    }
                </div>
            </div> */}
            <div className='mt-4'>
                <div className="text-base font-bold">
                    {t('language_setting')}
                </div>
                <div className={styles.toolbar}>
                    <LanguageSwitch />
                </div>
            </div>
            <div className='mt-4'>
                <div className="text-base font-bold">
                    {t('disable_setting')}
                </div>
                <div className="flex flex-col items-start text-sm mt-2 mb-4">
                    <div className="flex flex-row items-center justify-center cursor-pointer" onClick={onCheckChange.bind(null, 'localDisable')}>
                        <Checkbox checked={disableSetting.localDisable} onChange={() => void 0} />
                        {t('disable_on_current_page')}
                    </div>
                    <div className="flex flex-row items-center justify-center cursor-pointer" onClick={onCheckChange.bind(null, 'globalDisable')}>
                        <Checkbox checked={disableSetting.globalDisable} onChange={() => void 0} />
                        {t('disable_globally')}
                    </div>
                </div>
            </div>
            <div className='mt-4'>
                <div className="text-base font-bold">
                    MODEL SETTING
                </div>
                <div className="flex flex-col items-start text-sm mt-2 mb-4">
                    <div className="p-1 w-full flex flex-row items-center">
                        <h3 className="input-label w-24 shrink-0 mr-2">AI Provider</h3>
                        <div className='flex flex-row justify-start'>
                            <DropdownMenu
                                trigger='click'
                                align="left"
                                className='w-full py-2 cursor-pointer'
                                options={providers}
                                onClose={() => {
                                    setProviderOpen(false)
                                }}
                                onOpen={() => {
                                    setProviderOpen(true)
                                }}
                                onChange={onProviderChange}
                            >
                                <span
                                    className='flex flex-row items-center font-semibold justify-between group h-4 rounded-md  border w-40 py-4 px-2'
                                    onClick={() => {
                                        setProviderOpen(!providerOpen)
                                    }}
                                >
                                    <span>
                                        {setting.provider}
                                    </span>
                                    {/* <Input value={setting.provider} className='w-[280px]' onFocus={() => setProviderOpen(true)} /> */}
                                    <ChevronDown className={cn(
                                        'h-5 w-5 animate-transform transition-transform',
                                        providerOpen ? 'rotate-180' : 'rotate-0',
                                    )} />
                                </span>
                            </DropdownMenu>
                        </div>
                    </div>
                    <div className="p-1 w-full flex flex-row items-center">
                        <h3 className="input-label mr-2 whitespace-nowrap w-24 shrink-0 ">API KEY:</h3>
                        <Input placeholder={'API KEY'} value={setting.apiKey} className='w-[280px]' onChange={onValueChange.bind(null, 'apiKey')} />
                    </div>
                    {
                        currentProvider && currentProvider.id != 'custom' && (
                            <div className='pl-14 mb-2'>
                                Get API KEY at <a target="_blank" rel="noreferrer" className='link' href={currentProvider.siteUrl}>{currentProvider.name}</a>.
                            </div>
                        )
                    }
                    {
                        setting.apiKey && (
                            <div className="p-1 w-full flex flex-row items-center">
                                <h3 className="input-label w-24 shrink-0 mr-2">MODEL:</h3>
                                <div className='flex flex-row justify-start'>
                                    {/* <Input placeholder={'MODEL NAME'} value={setting.model} onChange={onValueChange.bind(null, 'model')} /> */}
                                    <DropdownMenu
                                        trigger='click'
                                        align="left"
                                        className='w-full py-2 cursor-pointer'
                                        options={models}
                                        onClose={() => {
                                            setOpen(false)
                                        }}
                                        onOpen={() => {
                                            setOpen(true)
                                        }}
                                        onChange={onModelChange}
                                        renderOption={(option) => {
                                            return (
                                                <div className='flex flex-col w-[250px] bg-white items-start justify-center px-1 py-1 hover:bg-gray-100 rounded m-1 overflow-hidden' onClick={() => {
                                                    onModelChange(option.value)
                                                }}>
                                                    <div className="flex flex-row items-center p-1 font-bold text-sm shrink-0">
                                                        {option.text}
                                                    </div>
                                                    {
                                                        option.context_length && option.pricing && (
                                                            <div className='flex flex-row items-center space-x-2  font-normal'>
                                                                <Badge variant='outline' >
                                                                    {formatNumber(option.context_length)}
                                                                </Badge>
                                                                <Badge variant='outline' >
                                                                    {formatCurrency(option.pricing.prompt * 1000000)}-{formatCurrency(option.pricing.completion * 1000000)}/M
                                                                </Badge>
                                                            </div>
                                                        )
                                                    }
                                                </div>
                                            )
                                        }}
                                    >
                                        <span className='flex flex-row items-center font-semibold group h-4 relative'>
                                            {
                                                loading && (
                                                    <Loading className='h-4 w-4 mr-2 absolute top-1/2 -translate-y-1/2 right-1' />
                                                )
                                            }
                                            <Input value={setting.model} className='w-[280px] pr-5' onClick={loadModel} onChange={onModelInput} />
                                        </span>
                                    </DropdownMenu>
                                </div>
                            </div>
                        )
                    }


                    {/* <div className="p-1 w-full flex flex-row items-center">
                        <h3 className="input-label whitespace-nowrap mr-2 w-24 shrink-0 ">BASE URL:</h3>
                        <Input placeholder={'https://openrouter.ai/api/v1'} value={setting.baseUrl} onChange={onValueChange.bind(null, 'baseUrl')} />
                    </div> */}
                    {/* <div className='p-1'>
                        You can get MODEL and API KEY at: <a className='link' target='_blank' rel="noreferrer" href="https://openrouter.ai/" >OpenRouter</a>.
                    </div> */}

                </div>
            </div>
            <div className='p-1 flex flex-row space-x-1 items-center justify-end'>
                <Button size='sm' onClick={onConfirm} >
                    {t('base:common.confirm', 'Confirm')}
                </Button>
                <Button size='sm' variant='secondary' onClick={() => {
                    onClose?.();
                }}>
                    {t('base:common.close', 'Close')}
                </Button>
            </div>
        </div>
    )
}
