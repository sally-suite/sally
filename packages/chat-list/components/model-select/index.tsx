import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "chat-list/components/ui/select";
import React, { useEffect, useState } from "react";
import { DEFAULT_MODEL, MODEL_LIST, VISION_MODEL_LIST } from 'chat-list/config/llm';
import { GptModel } from "chat-list/types/chat";
import { USER_SET_GEMINI_API_KEY, USER_SET_MODEL_API_BASE_URL, USER_SET_MODEL_API_KEY } from 'chat-list/config/openai';
import userApi from '@api/user'
import gptApi from '@api/gpt'
import { cn } from "chat-list/lib/utils";
import ModelSetting from 'chat-list/components/model-setting'
import { Plus } from "lucide-react"
import { useTranslation } from 'react-i18next';

import Tooltip from '../tooltip';
import Icon from '../icon';
import { getApiConfig, getLocalStore, setApiConfig, setLocalStore } from "chat-list/local/local";
// import useUserState from "chat-list/hook/useUserState";
import Modal from "../modal";
import useChatState from "chat-list/hook/useChatState";
import { buildChatMessage, memoize } from "chat-list/utils";
import Loading from "../loading";
import { VersionModelMapping } from "chat-list/config/model";
// import { PointConfig } from 'chat-list/config/price'

// export const VISION_MODEL_LIST = [
//     {
//         value: 'gemini-pro-vision',
//         name: 'GEMINI PRO VISION'
//     },
//     {
//         value: 'gpt-4-vision-preview',
//         name: 'GPT-4 VISION'
//     }
// ];

const ModelTip: any = {
    'gpt-4o-mini': ['Free Trial', 'Fast+'],
    'deepseek-chat': ['Free Trial', 'Fast+'],
    'gpt-4o': ['Basic+', ' Fast'],
    'o1-mini': ['Standard+', 'Slow'],
    'claude-3.5-sonnet': ['Pro', 'Slow'],
}

interface IModelSelectProps {
    className?: string;
    list?: GptModel[];
    value: GptModel;
    onChange: (value: GptModel) => void;
    type?: 'chat' | 'vision'
}

export const getModelList = memoize((version: 'free' | 'pro' | 'basic' | 'standard' | string) => {
    if (!version) {
        return MODEL_LIST.filter(item => item.value == DEFAULT_MODEL)
    }
    // if (VersionModelMapping[version]) {
    //     const list = VersionModelMapping[version];
    //     return MODEL_LIST.filter((item) => list.includes(item.value));
    // }
    return MODEL_LIST;
});

const getUserModels = async () => {
    const list = await gptApi.getModels();
    return list;
}

export const ModelSelect = (props: IModelSelectProps) => {
    const { type = 'chat', className, value, onChange } = props;
    const [open, setOpen] = useState(false)
    const { appendMsg, setAgentTools, plugin, user, setModel } = useChatState();

    const [models, setModels] = useState<{ value: string, name: string }[]>([]);
    const [modelMap, setModelMap] = useState<{ [x: string]: string }>({});
    // const { value: isAlert, setValue: setIsAlert } = useLocalStore('gemini-key-alert', false);
    const [isAlert, setIsAlert] = useState(false)
    // const { apiKey, baseUrl, setApiKey, setBaseUrl } = useModel();
    const [isEdit, setIsEdit] = useState(true);
    const { t } = useTranslation();
    // const { user } = useUserState();
    const apiLocalKey = `${USER_SET_MODEL_API_KEY}_${value}`;
    const apiBaseUrlKey = `${USER_SET_MODEL_API_BASE_URL}_${value}`;
    const apiKey = getLocalStore(apiLocalKey);
    const baseUrl = getLocalStore(apiBaseUrlKey);
    const [loading, setLoading] = useState(true);

    const checkApiKey = async () => {
        if (isAlert) {
            return;
        }
        const key = await userApi.getUserProperty(USER_SET_GEMINI_API_KEY);
        if (!key) {
            setOpen(true);
        }
    }

    const onOpen = (open: boolean) => {
        setOpen(open);
    }

    const onValueChange = async (value: GptModel | 'new-model') => {
        if (value === 'gemini-pro') {
            checkApiKey();
        }
        if (value === 'new-model') {
            setIsEdit(false);
            setOpen(true)
            return;
        }
        if (value == 'free') {
            appendMsg(buildChatMessage(`This model is free and may have rate limits and cannot use tools, so if it doesn't meet your requirements, try another model.`, 'text', 'assistant'))
        }

        const { apiKey } = await getApiConfig();
        if (!apiKey) {
            // if ((user.state == 'free' || user.version == 'trial') && (
            //     value === 'gpt-4'
            //     || value === 'gpt-4o'
            //     || value === 'o1-mini'
            //     || value === 'claude-3.5-sonnet'
            //     || value === 'glm-4'
            // )) {
            //     setIsAlert(true);
            //     return;
            // }
            if (VersionModelMapping[user.version]) {
                const list = VersionModelMapping[user.version];
                if (!list.includes(value)) {
                    setIsAlert(true);
                    return;
                }
            }
        }

        setIsEdit(true);
        onChange(value);
    }
    const onModelChange = async ({ model, apiKey, baseUrl }: { model: string, apiKey: string, baseUrl: string }) => {
        if (model.startsWith('gpt')) {
            models.filter(p => p.value.startsWith('gpt')).forEach(async ({ value }) => {
                await setApiConfig(value, apiKey, baseUrl);
            })
            setOpen(false);
            return;
        }

        // const apiLocalKey = `${USER_SET_MODEL_API_KEY}_${model}`;
        // const apiBaseUrlKey = `${USER_SET_MODEL_API_BASE_URL}_${model}`;
        // if (apiKey) {
        //     setLocalStore(apiLocalKey, apiKey)
        // }
        // if (baseUrl) {
        //     setLocalStore(apiBaseUrlKey, baseUrl)
        // }
        // 去除model首尾的空格
        const m = model.trim();
        await setApiConfig(m, apiKey, baseUrl);
        await gptApi.addModel(m)
        loadModels();
        setOpen(false);

    }
    const onConfirm = () => {
        setIsAlert(false);
    }
    const onRemove = async (model: string) => {
        await gptApi.removeModel(model)
        onChange('gpt-4o-mini')
        await loadModels();
        setOpen(false);
    }
    const setDefaultModel = async (list: string[]) => {
        if (value) {
            if (list.findIndex(p => p === value) === -1) {
                const val = list[0] as GptModel;
                setModel(val);
            }
        } else {
            const val = list[0] as GptModel;
            setModel(val);
        }
    }
    const initModelMap = async (modelList: { value: string, name: string }[]) => {
        const map = modelList.reduce((prev, cur) => {
            return {
                ...prev,
                [cur.value]: cur.name,
            }
        }, {});
        setModelMap(map);
    }

    const loadModels = async () => {
        try {
            let modelList = type === 'chat' ? getModelList(user?.version) : VISION_MODEL_LIST;
            if (plugin.models) {
                modelList = plugin.models.map((item) => {
                    return {
                        value: item,
                        name: item
                    }
                })
            }
            const list = await getUserModels();
            if (list) {
                const ls = list.map(item => {
                    return {
                        custom: true,
                        value: item.model,
                        name: item.model
                    }
                });
                modelList = modelList.concat(ls);
            }

            setModels(modelList)
            setDefaultModel(modelList.map(p => p.value))
            initModelMap(modelList);
        } catch (e) {
            console.log(e)
        }
    }
    const renderModelList = () => {
        if (plugin.models && plugin.models.length > 0) {
            return plugin.models.map((item) =>
                <SelectItem hideIndicator={true} key={item} className="h-6 cursor-pointer" value={item}>
                    {item}
                </SelectItem>
            )
        }
        return models.map((item) =>
            <SelectItem hideIndicator={true} key={item.value} className="h-auto cursor-pointer" value={item.value}>
                <div className="px-1 mb-1">
                    {item.name}
                </div>
                {/* <span className=" text-[12px] text-[#858585] ml-1">
                    {ModelTip[item.value]}
                </span> */}
                {
                    ModelTip?.[item.value] && ModelTip?.[item.value].length > 0 && (
                        <div className="flex flex-row items-center space-x-1 px-1">
                            {
                                (ModelTip?.[item.value] || []).map((label: string) => {
                                    return (
                                        <span key={label} className="text-xs text-[#858585] py-1 px-2 border rounded-sm">
                                            {label}
                                        </span>
                                    )
                                })
                            }
                        </div>
                    )
                }
            </SelectItem>
        )
    }
    const renderDefaultValue = () => {
        if (plugin.models && plugin.models.length > 0) {
            return plugin.models[0];
        }
        return models[0]?.value;
    }
    const initModelList = async () => {
        setLoading(true);
        if (!user?.isAuthenticated) {
            const modelList = type === 'chat' ? MODEL_LIST : VISION_MODEL_LIST;
            setModels(modelList)
            setDefaultModel(modelList.map(p => p.value))
            initModelMap(modelList);
        } else {
            await loadModels();
        }
        setLoading(false);
    }
    useEffect(() => {
        initModelList();
    }, [user?.version, user?.isAuthenticated])

    return (
        <div className="flex flex-row items-center">
            {
                loading && <Loading className="mr-2 h-6" />
            }
            {
                !loading && (
                    <Select
                        value={value}
                        defaultValue={renderDefaultValue()}
                        onValueChange={onValueChange}
                    >
                        <SelectTrigger className={cn("h-6 min-w-[90px] rounded-full", className)}>
                            <SelectValue placeholder="Theme" >
                                {modelMap[value]}
                            </SelectValue>
                        </SelectTrigger>
                        <SelectContent side="top" className="-left-2 ">
                            {
                                renderModelList()
                            }
                            <hr className="my-1" />
                            <SelectItem hideIndicator={true} className="h-6 cursor-pointer" value={'new-model'}>
                                <div className="flex flex-row items-center h-6 text-sm cursor-pointer" >
                                    <Plus height={16} width={16} className="mx-2 shrink-0" />New Model
                                </div>
                            </SelectItem>
                        </SelectContent>
                    </Select>
                )
            }

            {
                (!value.startsWith('glm')) && (
                    <Tooltip tip={t('common.set_openai_key', 'Set OpenAI Key')}>
                        <Icon name='openai' className="ml-1 cursor-pointer shrink-0" style={{
                            width: 16,
                            height: 16
                        }} onClick={() => {
                            setIsEdit(true);
                            onOpen(true)
                        }} />
                    </Tooltip>
                )
            }

            {
                !isEdit && (
                    <ModelSetting isEdit={isEdit} value={{ model: '' }} onOpen={onOpen} open={open} onChange={onModelChange} />

                )
            }
            {
                isEdit && (
                    <ModelSetting isEdit={isEdit} value={{ model: value, baseUrl, apiKey }} onOpen={onOpen} open={open} onChange={onModelChange} onRemove={onRemove} />

                )
            }
            {
                user?.version && (
                    <Modal
                        title='Sorry~'
                        open={isAlert}
                        showConfirm={true}
                        showClose={false}
                        onConfirm={onConfirm}
                        onClose={() => {
                            setIsAlert(false)
                        }}
                        confirmText="Ok"
                    >
                        <p className="px-1">
                            The current <b>{user?.version?.toUpperCase()}</b> version you are using does not support this model. you can upgrade your plan at <a
                                className=" text-blue-700"
                                target="_blank"
                                href="https://www.sally.bot/pricing" rel="noreferrer"
                            >
                                Price & Plan
                            </a>.
                        </p>
                    </Modal>
                )
            }

            {/* <Modal
                title='No Gemini API Key'
                open={open}
                showConfirm={true}
                showClose={false}
                onConfirm={onConfirm}
                onClose={() => {
                    setOpen(false);
                    setIsAlert(true)
                }}
                confirmText="Ok"
            >
                <p className="px-1">
                    Sorry~ you haven&apos;t set up your Gemini API Key yet.You can get one at this link {" "}
                    <a
                        className=" text-blue-700"
                        target="_blank"
                        href="https://makersuite.google.com/" rel="noreferrer"
                    >
                        Gemini AI
                    </a>.
                </p>
            </Modal> */}
        </div>

    )
}

export default ModelSelect;