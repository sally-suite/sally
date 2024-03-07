import { IGptService } from 'chat-list/types/api/gpt'
import { FunctionCall, IChatBody, IChatResult, ICompletionsBody, IEmbeddingsBody } from 'chat-list/types/chat';
import { isProd } from 'chat-list/utils';
import api from '@api/index';
import { getLocalStore, getToken } from 'chat-list/local/local';
import { USER_SET_APP_ID, USER_SET_OPENAI_API_HOST, USER_SET_OPENAI_API_KEY } from 'chat-list/config/openai';
import gptService from './gpt-sheet'
import * as openai from 'chat-list/service/open-ai'
import { mergeToolCalls } from 'chat-list/service/open-ai';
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
    chat: (chatBody: IChatBody, callback?: (done: boolean, result: IChatResult, stop: () => void) => void) => Promise<IChatResult> = async (chatBody: IChatBody, callback) => {
        const apiKey = getLocalStore(USER_SET_OPENAI_API_KEY)
        if (!apiKey) {
            const token = getToken();
            if (!token) {
                const result = await gptService.chat({
                    ...chatBody,
                    stream: false
                });
                return result;
            } else {
                const res: IChatResult = { content: '', tool_calls: [] };
                const { messages = [], temperature = 0, stream, ...rest } = chatBody;
                await api.chatStream({
                    messages,
                    temperature,
                    ...rest
                }, {}, async (done, text, abort) => {
                    // console.log('text', text)
                    const parts = text.split('\n');
                    const datas = [];
                    for (let i = 0; i < parts.length; i++) {
                        const part = parts[i];
                        if (!part) {
                            continue;
                        }
                        const line = parts[i];
                        const data = line.replace(/^data:/, '');
                        if (data == '[DONE]') {
                            break;
                        }
                        const value = JSON.parse(data);
                        datas.push(value)
                    }

                    // console.log(datas)
                    const choices = datas.filter(p => !!p).map(p => p.choices[0]).filter(p => !!p);
                    for (const choice of choices) {
                        const content = choice.delta?.content;
                        const toolCalls = choice.delta?.toolCalls;

                        if (content !== undefined && content != null) {
                            res.content += content;

                        }
                        if (toolCalls != undefined && toolCalls != null) {
                            res.tool_calls = mergeToolCalls(res.tool_calls, toolCalls);
                        }
                    }
                    await callback(done, res, abort);
                });

                return res;
            }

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