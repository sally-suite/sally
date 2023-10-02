import { isProd } from 'chat-list/utils';
import api from '../api';
import { IChatBody, IChatResult, ICompletionsBody } from "chat-list/types/chat";

// export const getMessages = async (conversationId: string | number) => {
//     return await api.getMessages({
//         params: {
//             conversationId,
//         },
//     });
// };

// export const sentMessage = async (
//     conversationId: string | number,
//     senderId: string | number,
//     message: string
// ) => {
//     return await api.sentMessage({
//         data: {
//             conversationId,
//             senderId,
//             message,
//         },
//     });
// };


export const chat = async (chatBody: IChatBody): Promise<IChatResult> => {
    const { messages = [], temperature = 0, ...rest } = chatBody;
    if (!isProd()) {
        console.log('chat input', JSON.stringify(chatBody));
    }
    const result = await api.chat({
        data: {
            messages,
            temperature,
            ...rest
        }
    });
    if (!isProd()) {
        console.log('chat output', result);
    }
    if (chatBody.functions && chatBody.functions.length > 0) {
        if (result.functionCall) {
            return {
                content: result.content,
                function_call: result.functionCall
            };
        }
    }
    return result;
};

export const completions = async (completionBody: ICompletionsBody) => {
    const { prompt = '', temperature = 0, ...rest } = completionBody;
    console.log('completions input', prompt);

    const result = await api.completions({
        data: {
            prompt,
            temperature,
            ...rest
        }
    });
    console.log('completions output', result);

    // console.log(result);
    return result;
}

export const speechToText = async (audio: string) => {
    const result: any = await api.speechToText({
        data: {
            audio
        }
    })
    // if (!isProd()) {
    console.log('chat output', result);
    return result;
};