import { GptModel, IChatBody, IChatResult, ICompletionsBody } from "chat-list/types/chat";
import sheetApi from '@api/sheet'
import { OPENAI_API_MODEL } from "chat-list/config/openai";
import { getLocalStore, setLocalStore, updateGptLimitNumber } from 'chat-list/local/local'
import { memoize } from "chat-list/utils";
// import { isProd } from "chat-list/utils";

// export const getMessages = async (
//     conversationId: string
// ): Promise<IMessageEntity[]> => {
//     return await getMessagesByConversation(conversationId);
// };

// export const sentMessage = async (
//     conversationId: string,
//     senderId: string,
//     message: string
// ) => {
//     return await addMessage(conversationId, senderId, message);
// };
export const getModel = async (): Promise<GptModel> => {
    let model = getLocalStore(OPENAI_API_MODEL) as GptModel
    if (model) {
        return model;
    }
    model = await sheetApi.getUserProperty(OPENAI_API_MODEL) as GptModel;
    setLocalStore(OPENAI_API_MODEL, model || 'gpt-3.5-turbo');
    return model;
}


export const chat = async (chatBody: IChatBody): Promise<IChatResult> => {
    // if (!isProd()) {
    // console.log('chat input', JSON.stringify(chatBody.messages, null, 2), chatBody.functions);
    // }

    const model = await getModel();
    const { messages = [], temperature = 0, ...rest } = chatBody;
    const result: any = await sheetApi.chat({
        model,
        messages,
        temperature,
        ...rest
    })
    updateGptLimitNumber();
    // if (!isProd()) {
    // console.log('chat output', result);
    // }
    if (chatBody.functions && chatBody.functions.length > 0) {
        if (result.function_call) {
            return {
                content: result.content,
                function_call: result.function_call
            };
        }
    }
    return result
};

export const completions = async (completionBody: ICompletionsBody) => {
    const { prompt = '', temperature = 0, ...rest } = completionBody;
    console.log('completions input', prompt);

    const result = await sheetApi.completions({
        prompt,
        temperature,
        model: '',
        ...rest
    });
    console.log('completions output', result);

    return result;
}

export const speechToText = async (audio: string) => {
    const result: any = await sheetApi.speechToText(audio)
    // if (!isProd()) {
    console.log('chat output', result);
    return result;
};