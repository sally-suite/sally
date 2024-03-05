import { IGptService } from 'chat-list/types/api/gpt'
import { FunctionCall, IChatBody, IChatResult, ICompletionsBody, IEmbeddingsBody } from 'chat-list/types/chat';
import { isProd } from 'chat-list/utils';
import api from '@api/index';
import { getLocalStore } from 'chat-list/local/local';
import { USER_SET_APP_ID, USER_SET_OPENAI_API_HOST, USER_SET_OPENAI_API_KEY } from 'chat-list/config/openai';
import gptService from './gpt-sheet'
import * as openai from 'chat-list/service/open-ai'
// const api_key = 'fastgpt-RNChA0nnzCWdjeUSvUB9zra165Mq6vw5rtu-65d2b6c4a06865cd2372d57b'
//https://kn.hiswi.cn/api


class GptServiceMock implements IGptService {
    embeddings = async (body: IEmbeddingsBody) => {
        const apiKey = getLocalStore(USER_SET_OPENAI_API_KEY)
        if (!apiKey) {
            const result = await gptService.embeddings(body);
            return result;
        }
        return await openai.embeddings(body);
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
            const result = await gptService.chat({
                ...chatBody,
                stream: false
            });
            return result;
        }

        const { messages = [], temperature = 0, stream = false, ...rest } = chatBody;
        if (!stream) {
            const result = await openai.chat({
                messages,
                temperature,
                ...rest
            });
            if (result.choices.length > 0) {
                return result.choices[0].message;
            } else {
                return {
                    content: '',
                };
            }
        } else {
            return await openai.chatStream({
                messages,
                temperature,
                stream,
                ...rest
            }, callback);
        }
    };

}

export default new GptServiceMock();