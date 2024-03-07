import { IGptService } from 'chat-list/types/api/gpt'
import { FunctionCall, IChatBody, IChatResult, ICompletionsBody, IEmbeddingsBody } from 'chat-list/types/chat';
import { isProd } from 'chat-list/utils';
import api from '@api/index';
import { getLocalStore } from 'chat-list/local/local';
import { USER_SET_APP_ID, USER_SET_OPENAI_API_HOST, USER_SET_OPENAI_API_KEY } from 'chat-list/config/openai';
import * as openai from 'chat-list/service/open-ai'
import { mergeToolCalls } from 'chat-list/service/open-ai';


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
                return result;
            } else {
                let res: IChatResult = { content: '', tool_calls: [] };
                let content = '';
                await api.chatStream({
                    messages,
                    temperature,
                    stream,
                    ...rest
                }, {}, async (done, text, abort) => {
                    content += text;
                    if (content.startsWith('{')) {
                        if (done) {
                            try {
                                res = JSON.parse(content);
                            } catch (e) {
                                res.content = content
                            }
                        }
                    } else {
                        res.content = content;
                    }
                    await callback(done, res, abort);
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
                messages,
                temperature,
                stream,
                ...rest
            }, callback);
        }
    };
}

export default new GptServiceMock();