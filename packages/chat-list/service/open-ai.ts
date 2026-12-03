import { IEmbeddingsBody } from 'chat-list/types/chat';
import { getCurrentModelConfig } from 'chat-list/local/local';
import { fail } from 'chat-list/components/ui/use-toast';

export type RetryConfig = {
  retries?: number;      // Retry count, default 3
  retryDelay?: number;   // Initial delay ms, default 500, exponential backoff
  retryOn?: number[];    // HTTP status codes to retry, default [500, 502, 503, 504]
};

export class ErrorWithCode extends Error {
    code: number;
    constructor(message: string, code: number) {
        super(message);
        this.code = code;
    }
}

/**
 * Generic retry wrapper (exponential backoff).
 * - Retries only for status codes in retryOn
 * - Delay: retryDelay * 2^attempt (e.g. 500ms → 1000ms → 2000ms)
 */
async function withRetry<T>(
  fn: () => Promise<T>,
  config: RetryConfig = {}
): Promise<T> {
  const {
    retries = 3,
    retryDelay = 500,
    retryOn = [500, 502, 503, 504],
  } = config;

  let lastError: any;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;

      const shouldRetry =
        attempt < retries &&
        error instanceof ErrorWithCode &&
        retryOn.includes(error.code);

      if (!shouldRetry) break;

      const delay = retryDelay * Math.pow(2, attempt);
      console.warn(`[Retry] attempt ${attempt + 1}/${retries}, waiting ${delay}ms... (status: ${error.code})`);
      await new Promise((res) => setTimeout(res, delay));
    }
  }

  throw lastError;
}

async function* makeTextSteamLineIterator(reader: ReadableStreamDefaultReader) {
    const utf8Decoder = new TextDecoder("utf-8");
    let { value: chunk, done: readerDone } = await reader.read();
    chunk = chunk ? utf8Decoder.decode(chunk, { stream: true }) : "";

    const re = /\r\n|\n|\r/gm;
    let startIndex = 0;

    for (; ;) {
        // eslint-disable-next-line prefer-const
        let result = re.exec(chunk);
        if (!result) {
            if (readerDone) {
                break;
            }
            const remainder = chunk.substr(startIndex);
            ({ value: chunk, done: readerDone } = await reader.read());
            chunk =
                remainder + (chunk ? utf8Decoder.decode(chunk, { stream: true }) : "");
            startIndex = re.lastIndex = 0;
            continue;
        }
        yield chunk.substring(startIndex, result.index);
        startIndex = re.lastIndex;
    }
    if (startIndex < chunk.length) {
        yield chunk.substr(startIndex);
    }
}

export function mergeToolCalls(toToolCalls: any[], fromToolCalls: any[]) {
    if (fromToolCalls.length <= 0) {
        return toToolCalls;
    }
    fromToolCalls.forEach(fromToolCall => {
        const matchingIndex = toToolCalls.findIndex(toToolCall => toToolCall.index === fromToolCall.index);

        if (matchingIndex !== -1) {
            const toToolCall = toToolCalls[matchingIndex];
            Object.keys(fromToolCall.function).forEach(key => {
                // Guard: some backends (e.g. vLLM) omit arguments on the first delta;
                // += on undefined would produce "undefined{...}" and break JSON.parse.
                toToolCall.function[key] = (toToolCall.function[key] ?? '') + fromToolCall.function[key];
            });
            Object.keys(fromToolCall).forEach(key => {
                if (key !== 'function') {
                    toToolCall[key] = fromToolCall[key];
                }
            });
        } else {
            toToolCalls.push(fromToolCall);
        }
    });

    return toToolCalls;
}

export const chat = async (body: any, retry?: RetryConfig) => {
    return withRetry(async () => {
        const { apiKey, baseUrl } = await getCurrentModelConfig();
        const key = apiKey;
        const response = await fetch(`${baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${key}`
            },
            body: JSON.stringify(body)
        });
        if (!response.ok) {
            fail(`Request failed with status ${response.status} ${response.statusText}`);
            throw new ErrorWithCode(`Request failed with status ${response.status} ${response.statusText}`, response.status);
        }
        const result = await response.json();
        return result;
    }, retry);
};

export const models = async (baseUrl: string, apiKey: string, retry?: RetryConfig) => {
    return withRetry(async () => {
        const key = apiKey;
        const response = await fetch(`${baseUrl}/models`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${key}`
            }
        });
        if (!response.ok) {
            if (response.status === 401 || response.status === 403) {
                fail('Unauthorized or Forbidden. Please check your API key and permissions.');
                throw new ErrorWithCode('Unauthorized or Forbidden. Please check your API key and permissions.', response.status);
            }
            fail(`Request failed with status ${response.status} ${response.statusText}`);
            throw new ErrorWithCode(`Request failed with status ${response.status} ${response.statusText}`, response.status);
        }
        const result = await response.json();
        return result;
    }, retry);
};

export const chatStream = async (body: any, callback: any, retry?: RetryConfig) => {
    return withRetry(async () => {
        const { apiKey, baseUrl } = await getCurrentModelConfig();
        const key = apiKey;
        try {
            const controller = new AbortController();
            window.abort = () => {
                controller.abort();
            }
            const response = await fetch(`${baseUrl}/chat/completions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${key}`
                },
                body: JSON.stringify(body),
                signal: controller.signal,
            });

            // Throw 500 here; withRetry retries before streaming starts — safe to retry
            if (!response.ok) {
                const body = await response.json();
                if (body.error) {
                    fail(body.error.message);
                    throw new ErrorWithCode(body.error.message, response.status);
                }
                fail(`Request failed with status ${response.status} ${response.statusText}`);
                throw new ErrorWithCode(`Request failed with status ${response.status} ${response.statusText}`, response.status);
            }

            const data = response.body;
            const reader = data.getReader();
            let done = false;
            const stop = () => {
                done = true;
                controller.abort();
            };
            const res: any = { content: '', reasoning_content: '', delta: { content: '', reasoning_content: '', }, tool_calls: [] };
            const lines = [];

            for await (const line of makeTextSteamLineIterator(reader)) {
                if (!(line as string).startsWith("data:")) {
                    continue;
                }
                lines.push(line);
                if (!line || line.includes('[DONE]')) {
                    continue;
                }
                const json: any = line.replace(/^data:/, '');
                const data = JSON.parse(json);
                if (data.choices && data.choices.length > 0) {
                    const choice = data.choices[0];
                    const content = choice.delta?.content;
                    const images = choice.delta?.images;
                    const reasoning_content = choice.delta?.reasoning_content || choice.delta?.reasoning;
                    const toolCalls = choice.delta?.tool_calls;

                    if (reasoning_content !== undefined && reasoning_content != null) {
                        res.reasoning_content += reasoning_content;
                        res.delta.reasoning_content = reasoning_content;
                    } else {
                        res.delta.reasoning_content = "";
                    }

                    if (content !== undefined && content != null) {
                        res.content += content;
                        res.delta.content = content;
                    } else {
                        res.delta.content = "";
                    }

                    if (images != undefined) {
                        res.delta.images = images;
                        res.images = images;
                    }

                    if (toolCalls != undefined) {
                        res.tool_calls = mergeToolCalls(res.tool_calls, toolCalls);
                    }

                    // Capture finish_reason: length (truncation / auto-continue) / tool_calls / stop
                    if (choice.finish_reason !== undefined && choice.finish_reason !== null) {
                        res.finish_reason = choice.finish_reason;
                    }
                } else if (data.error) {
                    fail(data.error.message);
                    throw new Error(JSON.stringify(data.error, null, 2));
                }
                if (callback && res) {
                    await callback(done, res, () => {
                        stop();
                    });
                }
            }
            if (callback) {
                await callback(true, '', () => {
                    stop();
                });
            }
            return res;
        } catch (error) {
            console.error('Request failed:', error);
            if (error.code == 403 || error.code == 401) {
                fail(error.message);
            }
            throw error;
        }
    }, retry);
};

export const embeddings = async (body: IEmbeddingsBody, retry?: RetryConfig) => {
    return withRetry(async () => {
        const { apiKey, baseUrl } = await getCurrentModelConfig();
        const key = apiKey;
        const response = await fetch(`${baseUrl}/embeddings`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${key}`
            },
            body: JSON.stringify(body)
        });
        if (!response.ok) {
            throw new ErrorWithCode(`Request failed with status ${response.status} ${response.statusText}`, response.status);
        }
        const result = await response.json();
        return result.data[0].embedding;
    }, retry);
};

export const generateImages = async (body: any, retry?: RetryConfig) => {
    return withRetry(async () => {
        const { apiKey, baseUrl } = await getCurrentModelConfig();
        const key = apiKey;
        const response = await fetch(`${baseUrl}/images/generations`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${key}`
            },
            body: JSON.stringify(body)
        });
        if (!response.ok) {
            throw new ErrorWithCode(`Request failed with status ${response.status} ${response.statusText}`, response.status);
        }
        const result = await response.json();
        return result;
    }, retry);
};