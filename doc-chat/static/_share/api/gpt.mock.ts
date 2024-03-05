import { IGptService } from 'chat-list/types/api/gpt'
import { IChatBody, IChatResult, IEmbeddingsBody } from 'chat-list/types/chat';
import { isProd } from 'chat-list/utils';
import api from '@api/index';
import { getLocalStore } from 'chat-list/local/local';
import { USER_SET_OPENAI_API_KEY } from 'chat-list/config/openai';
import * as openai from 'chat-list/service/open-ai'


class GptServiceMock implements IGptService {
    embeddings = async (body: IEmbeddingsBody) => {
        const apiKey = getLocalStore(USER_SET_OPENAI_API_KEY)
        if (!apiKey) {
            const result = await api.embeddings(body);
            return result;
        }
        const result = await openai.embeddings(body);
        return result;
    };
    speechToText = async (audio: string): Promise<string> => {
        const result: any = await api.speechToText({
            audio
        })
        if (!isProd()) {
            console.log('speechToText output', result);
        }
        return result;
    };
    chat: (chatBody: IChatBody, callback?: (done: boolean, text: string, stop: () => void) => void) => Promise<IChatResult> = async (chatBody: IChatBody, callback) => {
        // const { messages = [], temperature = 0, stream, ...rest } = chatBody;
        // if (!stream) {
        //     const result = await api.chat({
        //         messages,
        //         temperature,
        //         ...rest
        //     });
        //     return result;
        // } else {
        //     return api.chatStream({
        //         messages,
        //         temperature,
        //         ...rest
        //     }, {}, callback);
        // }
        const apiKey = getLocalStore(USER_SET_OPENAI_API_KEY)
        if (!apiKey) {
            const { messages = [], temperature = 0, stream, ...rest } = chatBody;
            if (!stream) {
                const result = await api.chat({
                    messages,
                    temperature,
                    ...rest
                });
                return result;
            } else {
                return api.chatStream({
                    messages,
                    temperature,
                    ...rest
                }, {}, callback);
            }
        }

        const { messages = [], temperature = 0, stream, ...rest } = chatBody;
        if (!stream) {
            const result = await openai.chat({
                // appId: "6575ed6379da3e6686b36cd4",
                // chatId: '65bdeef3a06865cd2372cafa',
                // detail: true,
                messages,
                temperature,
                ...rest
            });
            console.log(result)
            if (result.choices.length > 0) {
                return result.choices[0].message;
            } else {
                return {
                    content: '',
                };
            }
        } else {
            return await openai.chatStream({
                // appId: "6575ed6379da3e6686b36cd4",
                // chatId: '65bdeef3a06865cd2372cafa',
                // detail: true,
                messages,
                temperature,
                stream,
                ...rest
            }, callback);
        }
    };
}

export default new GptServiceMock();