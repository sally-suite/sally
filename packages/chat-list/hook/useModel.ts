import { useEffect, useState } from 'react'
import { USER_SET_MODEL_API_KEY, USER_SET_MODEL_API_BASE_URL } from 'chat-list/config/openai';
import { GptModel } from 'chat-list/types/chat';
import useLocalStore from './useLocalStore';
import { getModel, setModel } from 'chat-list/local/local';

interface IUseModel {
    model: GptModel,
    apiKey: string,
    baseUrl: string,
    setModel: (model: GptModel) => void;
    setApiKey: (key: string) => void;
    setBaseUrl: (url: string) => void;
}
const defaultValue = 'gpt-3.5-turbo';
export default function useModel(): IUseModel {
    // const [model, setCurrentModel] = useState<GptModel>(defaultValue)
    // const { value: model, setValue: setModelToLocal } = useLocalStore(USER_SET_AI_MODEL, defaultValue);
    const [model, setModelToLocal] = useState(defaultValue)
    const { value: apiKey, setValue: setApiKey } = useLocalStore(`${USER_SET_MODEL_API_KEY}_${model}`, '');
    const { value: baseUrl, setValue: setBaseUrl } = useLocalStore(`${USER_SET_MODEL_API_BASE_URL}_${model}`, '');

    // const loadModel = async () => {
    //     const agentModel = getAgentModel(plugin.action);
    //     if (!agentModel) {
    //         // set agent default model
    //         setCurrentModel(plugin.models[0])
    //     } else {
    //         setCurrentModel(agentModel)
    //     }
    // }
    // const setModel = (value: GptModel) => {
    //     // setModelToLocal(value)
    //     // await userApi.setUserProperty(USER_SET_AI_MODEL, value);
    //     setCurrentModel(value);
    //     setAgentModel(plugin.action, value)
    // }
    // useEffect(() => {
    //     loadModel()
    // }, [plugin])
    const setCurrentModel = async (model: GptModel) => {
        await setModel(model);
        setModelToLocal(model);
    }
    const init = async () => {
        const model = await getModel();
        setModelToLocal(model);
    }
    useEffect(() => {
        init()
    }, [])
    return {
        model,
        apiKey,
        baseUrl,
        setModel: setCurrentModel,
        setApiKey,
        setBaseUrl
    }
}
