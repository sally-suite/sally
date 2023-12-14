import { useEffect, useState } from 'react'
import sheetApi from '@api/sheet'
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
        const model = await sheetApi.getUserProperty(OPENAI_API_MODEL) as GptModel;
        setModelToLocal(model);
        if (typeof model === 'undefined' || model == null) {
            setModelToLocal(defaultValue)
            sheetApi.setUserProperty(OPENAI_API_MODEL, defaultValue);
        } else {
            setModelToLocal(model)
        }
    }
    const setModel = async (value: GptModel) => {
        setModelToLocal(value)
        await sheetApi.setUserProperty(OPENAI_API_MODEL, value);
    }
    useEffect(() => {
        loadModel()
    }, [])
    return {
        model,
        setModel
    }
}
