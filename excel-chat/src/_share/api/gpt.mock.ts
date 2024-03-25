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
                if (callback && result) {
                    await callback(true, result, null);
                }
                return result;
            } else {
                const res: any = { content: '', tool_calls: [] };
                const result = await api.chatStreamLine({
                    messages,
                    temperature,
                    stream,
                    ...rest
                }, {}, async (done, line, abort) => {
                    if (done) {
                        return callback(done, res, abort);
                    }
                    if (!line || line.includes('[DONE]')) {
                        return;
                    }
                    const json: any = line.replace(/^data:/, '');
                    const data = JSON.parse(json);
                    // lines.push(json)
                    if (data.choices && data.choices.length > 0) {
                        const choice = data.choices[0]
                        const content = choice.delta?.content;
                        const toolCalls = choice.delta?.toolCalls;
                        // console.log(content)
                        if (content !== undefined && content != null) {
                            res.content += content;

                        }
                        if (toolCalls != undefined) {
                            res.tool_calls = openai.mergeToolCalls(res.tool_calls, toolCalls);
                        }
                    }
                    if (callback && res) {
                        await callback(done, res, abort);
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