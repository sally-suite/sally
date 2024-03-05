import { IEmbeddingsBody } from 'chat-list/types/chat';
import { getLocalStore } from 'chat-list/local/local';
import { USER_SET_APP_ID, USER_SET_OPENAI_API_HOST, USER_SET_OPENAI_API_KEY } from 'chat-list/config/openai';

function mergeToolCalls(toToolCalls: any[], fromToolCalls: any[]) {
    if (fromToolCalls.length <= 0) {
        return toToolCalls;
    }
    fromToolCalls.forEach(fromToolCall => {
        const matchingIndex = toToolCalls.findIndex(toToolCall => toToolCall.index === fromToolCall.index);

        if (matchingIndex !== -1) {
            // 合并已存在的 toolCall
            const toToolCall = toToolCalls[matchingIndex];

            // 合并 function 对象的属性，例如 arguments 和 name
            Object.keys(fromToolCall.function).forEach(key => {
                toToolCall.function[key] += fromToolCall.function[key];
            });

            // 如果 fromToolCall 中有其他属性，也合并到 toToolCall 中
            Object.keys(fromToolCall).forEach(key => {
                if (key !== 'function') {
                    toToolCall[key] = fromToolCall[key];
                }
            });
        } else {
            // 如果不存在，则将整个 fromToolCall 添加到 toToolCalls 中
            toToolCalls.push(fromToolCall);
        }
    });

    return toToolCalls;
}

export const chat = async (body: any) => {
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
    // console.log(result)
    return result;
}

export const chatStream = async (body: any, callback: any) => {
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

    const data = response.body;
    const reader = data.getReader();
    const decoder = new TextDecoder();
    let done = false;
    const stop = () => {
        done = true;
        controller.abort();
    }
    const res: any = { content: '', tool_calls: [] };

    while (!done) {
        const { value, done: doneReading } = await reader.read();
        done = doneReading;
        const chunkValue = decoder.decode(value);
        // console.log(chunkValue)
        //data: {"id":"","object":"","created":0,"model":"","choices":[{"delta":{"content":"."},"index":0,"finish_reason":null}]}
        // 获取delta值

        // console.log(chunkValue)
        const parts = chunkValue.split('\n');
        // const event=parts[0].split(':')[1];
        // const data=
        // console.log(parts)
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
            i++;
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
        const choices = datas.filter(p => !!p).map(p => p.choices[0]);

        for (const choice of choices) {
            const content = choice.delta?.content;
            const toolCalls = choice.delta?.tool_calls;

            if (content !== undefined && content != null) {
                res.content += content;

            }
            if (toolCalls != undefined) {
                res.tool_calls = mergeToolCalls(res.tool_calls, toolCalls);
            }
        }
        // console.log(res);

        if (callback && res.content) {
            callback(done, res.content, () => {
                stop();
            });
        }
    }

    return res;

}
export const embeddings = async (body: IEmbeddingsBody) => {
    const apiHost = getLocalStore(USER_SET_OPENAI_API_HOST)
    const apiKey = getLocalStore(USER_SET_OPENAI_API_KEY)
    const appId = getLocalStore(USER_SET_APP_ID)
    const key = appId ? `${apiKey}-${appId}` : apiKey;
    const response = await fetch(`${apiHost}/v1/embeddings`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify(body)
    })
    if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
    } else {
        const result = await response.json();
        return result.data[0].embedding;
    }
}