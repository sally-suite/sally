import { useEffect, useState } from 'react'
import sheetApi from '@api/sheet'
import { OPENAI_API_MODEL } from 'chat-list/config/openai';
import { GptModel } from 'chat-list/types/chat';

interface IUseModel {
    model: GptModel,
    setModel: (model: GptModel) => void;
}

export default function useModel(): IUseModel {
    const [model, setModel] = useState<GptModel>('gpt-3.5-turbo');
    const loadModel = async () => {
        const model = await sheetApi.getUserProperty(OPENAI_API_MODEL) as GptModel;
        setModel(model);
    }
    useEffect(() => {
        loadModel()
    }, [])
    return {
        model,
        setModel
    }
}
