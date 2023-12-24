import { useEffect } from 'react'
import userApi from '@api/user'
import { OPENAI_API_MODEL } from 'chat-list/config/openai';
import { GptModel } from 'chat-list/types/chat';
import useLocalStore from './useLocalStore';

interface IUseModel {
    model: GptModel,
    setModel: (model: GptModel) => void;
}
const defaultValue = 'gpt-3.5-turbo';
export default function useModel(): IUseModel {
    const { value: model, setValue: setModelToLocal } = useLocalStore(OPENAI_API_MODEL, defaultValue);
    const loadModel = async () => {
        const model = await userApi.getUserProperty(OPENAI_API_MODEL) as GptModel;
        if (typeof model === 'undefined' || model == null) {
            setModelToLocal(defaultValue)
            userApi.setUserProperty(OPENAI_API_MODEL, defaultValue);
        } else {
            setModelToLocal(model)
        }
    }
    const setModel = async (value: GptModel) => {
        setModelToLocal(value)
        await userApi.setUserProperty(OPENAI_API_MODEL, value);
    }
    useEffect(() => {
        loadModel()
    }, [])
    return {
        model,
        setModel
    }
}
