import { IGptService } from 'chat-list/types/api/gpt'
import { IChatBody, IChatResult, ICompletionsBody } from 'chat-list/types/chat';
import { isProd } from 'chat-list/utils';
import api from '.';


const chat = async (body: any) => {
    const response = await fetch(`https://kn.hiswi.cn/api/v1/chat/completions`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer fastgpt-qTN1anjqVSgCkm383NwNKISH9zKmc9pEg`,
        },
        body: JSON.stringify(body)
    })
    const result = await response.json();
    console.log(result)
    return result;
}

const chatStream = async (body: any, callback) => {
    const controller = new AbortController();

    const response = await fetch(`https://kn.hiswi.cn/api/v1`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer fastgpt-qTN1anjqVSgCkm383NwNKISH9zKmc9pEg`,
        },
        body: JSON.stringify(body)
    })
    // const result = await response.json();
    if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
    }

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

        //data: {"id":"","object":"","created":0,"model":"","choices":[{"delta":{"content":"."},"index":0,"finish_reason":null}]}
        // 获取delta值
        // console.log(chunkValue)
        let datas = chunkValue.split('\n').map((line) => {
            if (line.includes('[DONE]')) {
                return null;
            }
            if (!line.trim()) {
                return null
            }
            const json = line.replace(/^data:/, '');
            const data = JSON.parse(json);
            result = data;
            return data;
        })

        const delta = datas.filter(p => !!p).map(p => p.choices[0].delta.content).join('')
        text += delta;

        if (callback) {
            callback(done, text, () => {
                stop();
            });
        }
    }
    if (callback) {
        callback(done, text, () => {
            stop();
        });
    }

    console.log(JSON.stringify(result.choices[0].message));
    const message = result.choices[0].message;
    const tool_calls = message?.tool_calls || [];
    return {
        tool_calls
    } as any;
}

class GptServiceMock implements IGptService {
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
        const { messages = [], temperature = 0, stream, ...rest } = chatBody;
        if (!stream) {
            const result = await chat({
                // appId: "6575ed6379da3e6686b36cd4",
                chatId: '65bdeef3a06865cd2372cafa',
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
                // appId: "6575ed6379da3e6686b36cd4",
                chatId: '65bdeef3a06865cd2372cafa',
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