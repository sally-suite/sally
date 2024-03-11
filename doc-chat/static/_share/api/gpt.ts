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
    chat: (chatBody: IChatBody, callback?: (done: boolean, result: IChatResult, stop: () => void) => void) => Promise<IChatResult> = async (chatBody: IChatBody, callback) => {
        const apiKey = getLocalStore(USER_SET_OPENAI_API_KEY)
        if (!apiKey) {
            const { messages = [], temperature = 0, stream, ...rest } = chatBody;
            if (!stream) {
                const result = await api.chat({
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
                const res: any = { content: '', tool_calls: [] };
                const result = await api.chatStream({
                    messages,
                    temperature,
                    stream,
                    ...rest
                }, {}, async (done, chunkValue, abort) => {
                    const parts = chunkValue.split('\n');
                    const lines = [];
                    for (let i = 0; i < parts.length; i++) {
                        const part = parts[i];
                        if (!part) {
                            continue;
                        }
                        const line = parts[i];
                        // console.log('json:' + parts[i])
                        const json = line.replace(/^data:/, '');
                        lines.push(json)
                    }
                    const datas = lines.map((line) => {
                        if (line.includes('[DONE]')) {
                            return null;
                        }
                        if (!line.trim()) {
                            return null
                        }
                        const data = JSON.parse(line);
                        // result = data;
                        return data;
                    })

                    const choices = datas.filter(p => !!p).map(p => p.choices[0]).filter(p => !!p);

                    for (const choice of choices) {
                        const content = choice.delta?.content;
                        const toolCalls = choice.delta?.toolCalls;

                        if (content !== undefined && content != null) {
                            res.content += content;

                        }
                        if (toolCalls != undefined) {
                            res.tool_calls = openai.mergeToolCalls(res.tool_calls, toolCalls);
                        }
                    }

                    if (callback && res) {
                        await callback(done, res, () => {
                            stop();
                        });
                    }
                });
                return res;
            }
        }

        const { messages = [], temperature = 0, stream, ...rest } = chatBody;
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