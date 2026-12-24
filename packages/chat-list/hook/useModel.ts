import { useEffect } from 'react';
import { USER_SET_MODEL_API_KEY, USER_SET_MODEL_API_BASE_URL, USER_SET_AI_PROVIDER, USER_SET_AI_MODEL } from 'chat-list/config/openai';
import { GptModel } from 'chat-list/types/chat';
import { getModel, setModel, getProvider, setProvider, setApiKey, getApiKey, getBaseUrl, setBaseUrl } from 'chat-list/local/local';
import userApi from '@api/user';
import { hydrateSettingsStore, useSettingsState } from 'chat-list/store/chat-adapter';

interface IUseModel {
    model: GptModel,
    provider: string,
    enableThinking: boolean,
    setEnableThinking: (enable: boolean) => void,
    setProvider: (provider: string) => void;
    setModel: (model: GptModel) => void;
    setApiKey: (provider: string, key: string) => void;
    setBaseUrl: (provider: string, url: string) => void;
    getApiKey: (provider: string) => Promise<string>;
    getBaseUrl: (provider: string) => Promise<string>;
}

// 状态保存在 settings-store；这里只负责带副作用的写入（localStorage + 同步用户属性）
export default function useModel(): IUseModel {
    const { model, setModel: setModelState, provider, setProvider: setProviderState, enableThinking, setEnableThinking } = useSettingsState();

    const setCurrentModel = async (model: GptModel) => {
        await setModel(model);
        setModelState(model);
        await userApi.setUserProperty(USER_SET_AI_MODEL, model);
    };
    const setCurrentProvider = async (provider: string) => {
        await setProvider(provider);
        setProviderState(provider);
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
        setModelState(model);
        setProviderState(provider);
    };
    useEffect(() => {
        init();
        hydrateSettingsStore();
    }, []);
    return {
        provider,
        model,
        enableThinking,
        setEnableThinking,
        setModel: setCurrentModel,
        setProvider: setCurrentProvider,
        setApiKey: setApiKeyByProvider,
        getApiKey,
        setBaseUrl: setBaseUrlByProvider,
        getBaseUrl
    };
}
