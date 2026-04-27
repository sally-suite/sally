import { useEffect, useState } from 'react';
import { USER_SET_MODEL_API_KEY, USER_SET_MODEL_API_BASE_URL, USER_SET_AI_PROVIDER, USER_SET_AI_MODEL } from 'chat-list/config/openai';
import { GptModel } from 'chat-list/types/chat';
import { getModel, setModel, getProvider, setProvider, setApiKey, getApiKey, getBaseUrl, setBaseUrl, ENABLE_THINKING } from 'chat-list/local/local';
import { DEFAULT_MODEL } from 'chat-list/config/llm';
import userApi from '@api/user';
import useLocalStore from './useLocalStore';

interface IModel {
    id: string,
    name: string,
    version: string,
    disabled: boolean,
    price: number,
}

interface IUseModel {
    model: GptModel,
    // apiKey: string,
    // baseUrl: string,
    provider: string,
    models: IModel[],
    enableThinking: boolean,
    setEnableThinking: (enable: boolean) => void,
    setProvider: (provider: string) => void,
    setModel: (model: GptModel) => void;
    setApiKey: (provider: string, key: string) => void;
    setBaseUrl: (provider: string, url: string) => void;
    getApiKey: (provider: string) => Promise<string>;
    getBaseUrl: (provider: string) => Promise<string>;
    setModels: (models: IModel[]) => void;
}
export default function useModel(): IUseModel {
    // const [model, setCurrentModel] = useState<GptModel>(defaultValue)
    // const { value: model, setValue: setModelToLocal } = useLocalStore(USER_SET_AI_MODEL, defaultValue);
    const [model, setModelToLocal] = useState(DEFAULT_MODEL);
    const [provider, setProviderToLocal] = useState('');
    const [models, setModels] = useState<IModel[]>([]);
    const { value: enableThinking, setValue: setEnableThinking } = useLocalStore<boolean>(ENABLE_THINKING, false)

    const setCurrentModel = async (model: GptModel) => {
        await setModel(model);
        setModelToLocal(model);
        await userApi.setUserProperty(USER_SET_AI_MODEL, model);
    };
    const setCurrentProvider = async (provider: string) => {
        await setProvider(provider);
        setProviderToLocal(provider);
        await userApi.setUserProperty(USER_SET_AI_PROVIDER, provider);
    };
    const setApiKeyByProvider = async (provider: string, key: string) => {
        setApiKey(provider, key);
        await userApi.setUserProperty(`${USER_SET_MODEL_API_KEY}_${provider}`, key);
    }
    const setBaseUrlByProvider = async (provider: string, url: string) => {
        setBaseUrl(provider, url);
        await userApi.setUserProperty(`${USER_SET_MODEL_API_BASE_URL}_${provider}`, url);
    }
    const init = async () => {
        const model = await getModel();
        const provider = await getProvider();
        setModelToLocal(model);
        setProviderToLocal(provider);
    };
    useEffect(() => {
        init();
    }, []);
    return {
        provider,
        model,
        models,
        enableThinking,
        setEnableThinking,
        setModels,
        setModel: setCurrentModel,
        setProvider: setCurrentProvider,
        setApiKey: setApiKeyByProvider,
        getApiKey,
        setBaseUrl: setBaseUrlByProvider,
        getBaseUrl
    };
}
