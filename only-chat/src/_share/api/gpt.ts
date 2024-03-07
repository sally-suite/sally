import { IGptService } from 'chat-list/types/api/gpt'
import { IChatBody, IChatResult, ICompletionsBody, IEmbeddingsBody } from 'chat-list/types/chat';
import { isProd } from 'chat-list/utils';
import api from '.';
import { getLocalStore } from 'chat-list/local/local';
import { USER_SET_APP_ID, USER_SET_OPENAI_API_HOST, USER_SET_OPENAI_API_KEY } from 'chat-list/config/openai';
import { mergeToolCalls } from 'chat-list/service/open-ai';

// const api_key = 'fastgpt-RNChA0nnzCWdjeUSvUB9zra165Mq6vw5rtu-65d2b6c4a06865cd2372d57b'
//https://kn.hiswi.cn/api
const chat = async (body: any) => {
    const apiHost = getLocalStore(USER_SET_OPENAI_API_HOST)
    const apiKey = getLocalStore(USER_SET_OPENAI_API_KEY)
    const appId = getLocalStore(USER_SET_APP_ID)
    const key = appId ? `${apiKey}-${appId}` : apiKey;
    const response = await fetch(`${apiHost}/v1/chat/completions`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify(body)
    })
    const result = await response.json();
    console.log(result)
    return result;
}

const chatStream = async (body: any, callback: any) => {
    const apiHost = getLocalStore(USER_SET_OPENAI_API_HOST)
    const apiKey = getLocalStore(USER_SET_OPENAI_API_KEY)
    const appId = getLocalStore(USER_SET_APP_ID)

    const controller = new AbortController();
    const key = appId ? `${apiKey}-${appId}` : apiKey;
    const response = await fetch(`${apiHost}/v1/chat/completions`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify(body)
    })
    // const result = await response.json();
    if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
    }
    const res: IChatResult = { content: '', tool_calls: [] };

    const data = response.body;
    const reader = data.getReader();
    const decoder = new TextDecoder();
    let done = false;
    let text = '';
    const stop = () => {
        done = true;
        controller.abort();
    }
    let result: any;
    while (!done) {
        const { value, done: doneReading } = await reader.read();
        done = doneReading;
        let chunkValue = decoder.decode(value);
        // console.log(chunkValue)
        const parts = chunkValue.split('\n\n');
        const lines = [];

        for (let i = 0; i < parts.length; i++) {
            const part = parts[i];

            if (!part) {
                continue;
            }
            const ps = part.split('\n');
            const status = ps[0];
            if (status === 'event: moduleStatus') {
                continue;
            }
            if (status === 'event: answer') {
                let line = ps[1];
                // console.log('json:' + parts[i + 1])
                const json = line.replace(/^data:/, '');
                lines.push(json)
            }
        }
        let datas = lines.map((line) => {
            if (line.includes('[DONE]')) {
                return null;
            }
            if (!line.trim()) {
                return null
            }
            const data = JSON.parse(line);
            result = data;
            return data;
        })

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
        await callback(done, res, stop);

    }
    return res;
}

class GptServiceMock implements IGptService {
    embeddings: (body: IEmbeddingsBody) => Promise<number[]>;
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
        const { messages = [], temperature = 0, stream, ...rest } = chatBody;
        if (!stream) {
            const result = await chat({
                detail: true,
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
            return await chatStream({
                detail: true,
                messages,
                temperature,
                stream,
                ...rest
            }, callback);
        }

    };
    completions: (body: ICompletionsBody) => Promise<string> = async (body: ICompletionsBody) => {
        const { prompt = '', temperature = 0, ...rest } = body;
        if (!isProd()) {
            console.log('completions input', prompt);
        }
        const result = await api.completions({
            prompt,
            temperature,
            ...rest
        });
        return result;
    };

}

export default new GptServiceMock();