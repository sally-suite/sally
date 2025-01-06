import React, { useEffect, useState } from 'react';
import styles from './index.module.css';
import plugins from '../plugins'
// import useChromeStore from 'chat-list/hook/useChromeStore';
import Toolbar from '../toolbar';
import Checkbox from '../checkbox';
import { useTranslation } from 'react-i18next';
import LanguageSwitch from '../language-switch'
import useDir from '../store/useDir';
import { Input } from 'chat-list/components/ui/input';
import { getApiConfig, getModel, setApiConfig, setModel } from 'chat-list/local/local';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from 'chat-list/components/ui/select';
import { cn } from 'chat-list/lib/utils';
import { MODEL_LIST } from 'chat-list/config/llm';
import DropdownMenu from '../dropdown-menu';
import { ChevronUp, X } from 'lucide-react';
import { Button } from 'chat-list/components/ui/button';
import { ModelIcon, ModelTip } from 'chat-list/config/model';
import { Badge } from 'chat-list/components/ui/badge';
import gptApi from '@api/gpt'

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
    const [setting, setSetting] = useState<{ model: string, apiKey: string, baseUrl: string, custom?: boolean }>({
        model: 'gpt-4o-mini',
        baseUrl: '',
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
        setApiConfig(setting.model, setting.apiKey, setting.baseUrl);
        setModel(setting.model)
        await gptApi.addModel(setting.model)
        onClose?.();
    }

    const onModelChange = (value: string) => {
        setSetting({ ...setting, model: value });
    }
    const initKey = async () => {
        const model = await getModel();
        const config = await getApiConfig(model);
        console.log(config)
        setSetting({
            model: config.model,
            apiKey: config.apiKey,
            baseUrl: config.apiHost
        })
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
                        <h3 className="input-label w-24 shrink-0 mr-2">MODEL:</h3>
                        <div className='flex flex-row justify-start'>
                            <Input placeholder={'MODEL NAME'} value={setting.model} onChange={onValueChange.bind(null, 'model')} />

                            {/* <DropdownMenu
                                className='w-auto border p-2 rounded-md cursor-pointer'
                                options={MODEL_LIST.map(({ value, name }) => {
                                    return {
                                        value,
                                        text: name
                                    }
                                })}
                                onClose={() => {
                                    setOpen(false)
                                }}
                                onOpen={() => {
                                    setOpen(true)
                                }}
                                onChange={onModelChange}
                                renderOption={(item) => {
                                    return (
                                        <div className='flex flex-row w-[250px] bg-white items-center justify-start px-1 py-1 hover:bg-gray-100 rounded m-1 overflow-hidden' onClick={() => {
                                            onModelChange(item.value)
                                        }}>
                                            <div className="flex flex-row items-center px-1 font-bold text-sm shrink-0">
                                                <span className=' whitespace-nowrap ml-1'>
                                                    {item.text}
                                                </span>
                                            </div>
                                            {
                                                ModelTip?.[item.value] && ModelTip?.[item.value].length > 0 && (
                                                    <Badge variant="outline" className='px-1'>
                                                        {ModelTip?.[item.value][0]}
                                                    </Badge>
                                                )
                                            }
                                        </div>
                                    )
                                }}
                            >
                                <span className='flex flex-row items-center font-semibold group h-4'>
                                    {
                                        setting.model
                                    }
                                    <ChevronUp className={(cn(
                                        'h-4 w-4 group-hover:rotate-180 transition-all duration-300 ease-in-out ml-2',
                                        open ? "rotate-180" : ""))
                                    } />
                                </span>
                            </DropdownMenu> */}
                        </div>
                    </div>
                    <div className="p-1 w-full flex flex-row items-center">
                        <h3 className="input-label mr-2 whitespace-nowrap w-24 shrink-0 ">API KEY:</h3>
                        <Input placeholder={'API KEY'} value={setting.apiKey} onChange={onValueChange.bind(null, 'apiKey')} />
                    </div>
                    <div className="p-1 w-full flex flex-row items-center">
                        <h3 className="input-label whitespace-nowrap mr-2 w-24 shrink-0 ">BASE URL:</h3>
                        <Input placeholder={'https://api.openai.com/v1'} value={setting.baseUrl} onChange={onValueChange.bind(null, 'baseUrl')} />
                    </div>
                    <div className='p-1'>
                        You can get MODEL and API KEY at: <a className='link' target='_blank' rel="noreferrer" href="https://openrouter.ai/" >OpenRouter</a> or  <a className='link' target='_blank' rel="noreferrer" href="https://platform.openai.com/">Open AI</a>
                    </div>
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
