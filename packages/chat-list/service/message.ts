import { GptModel, IChatBody, IChatResult, ICompletionsBody, IMessageBody, ToolFunction } from "chat-list/types/chat";
import gptApi from '@api/gpt';

import { USER_SET_AI_MODEL } from "chat-list/config/openai";
import { getLocalStore, setLocalStore } from 'chat-list/local/local'
import { extractJsonDataFromMd, template } from "chat-list/utils";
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
    let model = getLocalStore(USER_SET_AI_MODEL) as GptModel
    if (model) {
        return model;
    }
    // model = await userApi.getUserProperty(USER_SET_AI_MODEL) as GptModel;
    model = 'gpt-3.5-turbo';
    setLocalStore(USER_SET_AI_MODEL, model);
    return model;
}


export const chat = async (chatBody: IChatBody, callback?: (done: boolean, result: IChatResult, stop: () => void) => void): Promise<IChatResult> => {
    // if (!isProd()) {
    // console.log('chat input', chatBody.messages, chatBody.tools);
    // }

    const { stream } = chatBody;
    if (!stream) {
        return chatJson(chatBody);
    } else {
        return chatStream(chatBody, callback);
    }
};
//tools?: ToolFunction[], temperature = 0.5
export const chatByPrompt = async (prompt = '', input = '', options: Partial<IChatBody> = {}, callback?: (done: boolean, result: IChatResult, stop: () => void) => void) => {
    const messages: IMessageBody[] = [
        { role: 'system', content: prompt }
    ];
    if (input) {
        messages.push({ role: 'user', content: input });
    }
    const result = await chat({
        messages,
        ...options
    }, callback);
    return result;
}

export const chatJson = async (chatBody: IChatBody): Promise<IChatResult> => {
    // if (!isProd()) {
    // console.log('chat input', chatBody.messages, chatBody.tools);
    // }


    const { model: initModel, messages = [], tools, temperature = 0, ...rest } = chatBody;
    let model = initModel; //await getModel();
    if (!model) {
        model = await getModel();
    }
    const result: any = await gptApi.chat({
        model,
        messages,
        temperature,
        tools: tools && tools.length > 0 ? tools : undefined,
        ...rest
    })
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
    if (chatBody.tools && chatBody.tools.length > 0) {
        if (result.tools) {
            return {
                content: result.content,
                tool_calls: result.tool_calls
            };
        }
    }
    return result
};

export const chatStream = async (chatBody: IChatBody, callback?: (done: boolean, result: IChatResult, stop: () => void) => void): Promise<IChatResult> => {

    const { model: initModel, messages = [], temperature = 0.5, tools, ...rest } = chatBody;
    let model = initModel; //await getModel();
    if (!model) {
        model = await getModel();
    }
    const result: any = await gptApi.chat({
        model,
        messages,
        temperature,
        tools: tools && tools.length > 0 ? tools : undefined,
        ...rest
    }, callback);
    // if (!isProd()) {
    //     console.log('chat output', result);
    // }
    // if (chatBody.functions && chatBody.functions.length > 0) {
    //     if (result.function_call) {
    //         return {
    //             content: result.content,
    //             function_call: result.function_call
    //         };
    //     }
    // }
    // if (chatBody.tools && chatBody.tools.length > 0) {
    //     if (result.tools) {
    //         return {
    //             content: result.content,
    //             tool_calls: result.tool_calls
    //         };
    //     }
    // }
    return result
};

export const completions = async (completionBody: ICompletionsBody) => {
    const { prompt = '', temperature = 0, ...rest } = completionBody;
    // console.log('completions input', prompt);

    const result = await gptApi.completions({
        prompt,
        temperature,
        model: '',
        ...rest
    });
    // console.log('completions output', result);

    return result;
}

export const speechToText = async (audio: string) => {
    const result: any = await gptApi.speechToText(audio)
    // if (!isProd()) {
    console.log('chat output', result);
    return result;
};


export const chatByTemplate = async (promptTemplate: string, data?: Record<string, string>, options: Partial<IChatBody> = {}) => {
    const prompt = template(promptTemplate, data || {})
    const result = await chatByPrompt(prompt, '', {
        temperature: 0.8,
        stream: false,
        ...options
    });
    return result;
}