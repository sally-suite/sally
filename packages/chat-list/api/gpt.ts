import { IGptService } from 'chat-list/types/api/gpt'
import { IChatBody, IChatResult, IEmbeddingsBody } from 'chat-list/types/chat';
import { isProd } from 'chat-list/utils';
import api from './index';
import { getCurrentModelConfig, getToken } from 'chat-list/local/local';
import * as openai from 'chat-list/service/open-ai'
import { IGetImagesOptions } from 'chat-list/types/image';
import { fail } from 'chat-list/components/ui/use-toast';
import type { RequestConfig, StreamRequestConfig } from 'chat-list/utils/request';

class GptServiceMock implements IGptService {
    embeddings = async (body: IEmbeddingsBody) => {
        const { apiKey } = await getCurrentModelConfig();

        if (!apiKey) {
            const token = getToken();
            if (token) {
                return await api.embeddings(body);
            }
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
        // Auto-continue remaining content when finish_reason === 'length'.
        // Guard: only for plain-text truncation continuation (broken tool_calls
        // arguments cannot be reliably stitched, so keep returning 'length'
        // and let the upper layer self-heal after a parse failure); at most
        // 2 continuation rounds; disabled when auto_continue_on_length === false.
        const MAX_CONTINUE = 2;
        const CONTINUE_PROMPT = 'Continue exactly from where the previous output stopped. Do not repeat any content already produced.';
        if (chatBody.auto_continue_on_length === false) {
            return await this.doChat(chatBody, callback);
        }
        // Merged view: all pass callbacks write into the same accumulated
        // result, and intermediate done signals are suppressed (otherwise the
        // plugin would finalize the bubble and produce a new message on each
        // pass). After the loop, the wrapper emits a single final done so the
        // frontend sees one bubble that keeps appending.
        let merged: any = null;
        let baseContent = '';
        let messages = chatBody.messages || [];
        let lastStop: any = null;
        const wrappedCallback = async (done: boolean, res: any, stop: any) => {
            if (typeof stop === 'function') {
                lastStop = stop;
            }
            if (!res) {
                return callback && callback(done, res, stop);
            }
            if (!merged) {
                merged = { ...res, content: '', delta: { content: '', reasoning_content: '' }, tool_calls: [] };
            }
            merged.content = baseContent + (res.content || '');
            if (res.delta) merged.delta = res.delta;
            if (res.reasoning_content !== undefined) merged.reasoning_content = res.reasoning_content;
            if (res.images) merged.images = res.images;
            if (res.tool_calls && res.tool_calls.length) merged.tool_calls = res.tool_calls;
            if (res.finish_reason !== undefined) merged.finish_reason = res.finish_reason;
            // Suppress intermediate done: the plugin finalizes and resets the
            // current bubble as soon as it receives done
            return callback && callback(done && false, merged, stop);
        };
        let result: any;
        try {
            for (let i = 0; i <= MAX_CONTINUE; i++) {
                result = await this.doChat(i === 0 ? chatBody : { ...chatBody, messages }, wrappedCallback);
                console.log('[llm][auto-continue] pass #' + i + ': finish_reason=', result?.finish_reason,
                    'passContentLen=', (result?.content || '').length,
                    'toolCalls=', result?.tool_calls?.length || 0);
                if (!result) break;
                if (result.finish_reason !== 'length') break;
                if (result.tool_calls && result.tool_calls.length) {
                    console.log('[llm][auto-continue] skip further continue: tool_calls present (arguments truncated)');
                    break;
                }
                if (i === MAX_CONTINUE) break;
                let passContent = result.content || '';
                // Simple overlap dedup: trim the continuation if its start
                // duplicates the tail of the existing content
                const tail = baseContent.slice(-300);
                for (let k = Math.min(passContent.length, tail.length); k > 0; k--) {
                    if (tail.endsWith(passContent.slice(0, k))) {
                        console.log('[llm][auto-continue] trimmed overlap of', k, 'chars');
                        passContent = passContent.slice(k);
                        break;
                    }
                }
                baseContent += passContent;
                console.log('[llm][auto-continue] merged contentLen=', baseContent.length, ', requesting next chunk');
                messages = [
                    ...messages,
                    // Use the deduped passContent instead of the raw
                    // result.content, so the model does not continue from a
                    // duplicated tail and repeat itself
                    { role: 'assistant', content: passContent || '' },
                    { role: 'user', content: CONTINUE_PROMPT }
                ];
            }
        } catch (e) {
            // Fallback: still let the plugin finalize the bubble on error so
            // it does not stay stuck in processing
            console.error('[llm][auto-continue] error during continuation:', e);
            if (merged && callback) {
                await callback(true, merged, lastStop);
            }
            throw e;
        }
        // Final flush: hand the complete content to the plugin in one shot so
        // it finalizes the same bubble. merged.content is already baseContent
        // + the last pass (accumulated continuously by wrappedCallback); do
        // not write baseContent back into it — it lacks the last pass (not
        // appended before break) and doing so would drop the final segment.
        if (merged && callback) {
            await callback(true, merged, lastStop);
        }
        console.log('[llm][auto-continue] final: contentLen=', (merged?.content || '').length,
            'finish_reason=', merged?.finish_reason);
        return merged || result;
    };

    doChat = async (chatBody: IChatBody, callback?: (done: boolean, result: IChatResult, stop: () => void) => void) => {
        const config = await getCurrentModelConfig();
        const { apiKey } = config;
        // A selected model source pins frontend-loop calls to the desk
        // chat_proxy: 'local'/'sally' resolve there; 'ent:<id>' is forwarded
        // to that source (the desk server resolves credentials server-side).
        const sourceId = (config as any)?.sourceId;
        const proxyConfig = (sourceId ? { useLocalScope: true } : {}) as RequestConfig & StreamRequestConfig;
        const sourceBody = sourceId && sourceId !== 'local' ? { sourceId } : {};

        if (!apiKey) {
            const { messages = [], temperature = 0, stream, ...rest } = chatBody;
            if (!stream) {
                const res = await api.chat({
                    messages,
                    temperature,
                    ...sourceBody,
                    ...rest
                }, proxyConfig);
                let result;
                if (res.choices.length > 0) {
                    result = { ...res.choices[0].message, finish_reason: res.choices[0].finish_reason };
                } else {
                    result = {
                        content: '',
                    };
                }
                if (callback && result) {
                    await callback(true, result, null);
                }
                return result;
            } else {
                const res: any = { content: '', reasoning_content: '', delta: { reasoning_content: '', content: '' }, tool_calls: [] };
                let lastLine = '';
                await api.chatStreamLine({
                    messages,
                    temperature,
                    stream,
                    ...sourceBody,
                    ...rest
                }, proxyConfig, async (done, line, abort) => {
                    if (done) {
                        // If an unparsed residual line remains after the
                        // stream ends, the final chunk (usually carrying
                        // finish_reason and the tool_calls tail) was silently
                        // dropped
                        if (lastLine) {
                            console.warn('[llm] dropped unparseable tail line:', lastLine.slice(0, 200));
                        }
                        return callback(done, res, abort);
                    }
                    if (!line || line.includes('[DONE]')) {
                        // Never emit callbacks for blank lines between SSE
                        // events or [DONE]: res.delta.content still holds the
                        // previous chunk, and re-emitting it would make
                        // downstream insert the same content twice
                        return;
                    }
                    const json: any = line.replace(/^data:/, '');
                    let data;
                    try {
                        data = JSON.parse(lastLine + json);
                        lastLine = '';
                    } catch (e) {
                        lastLine = json;
                        return;
                    }
                    // lines.push(json)
                    if (data.choices && data.choices.length > 0) {
                        const choice = data.choices[0]
                        // Record the finish reason (length=truncated /
                        // tool_calls / stop) to help diagnose issues such as
                        // truncated tool_call arguments
                        if (choice.finish_reason) {
                            console.log('[llm] finish_reason:', choice.finish_reason, 'model:', data.model);
                            res.finish_reason = choice.finish_reason;
                        }

                        if (choice.delta?.reasoning_content) {
                            res.reasoning_content += choice.delta?.reasoning_content;
                            res.delta.reasoning_content = choice.delta?.reasoning_content;
                        } else {
                            res.delta.reasoning_content = '';
                        }
                        if (choice.delta?.content) {
                            res.content += choice.delta?.content;
                            res.delta.content = choice.delta?.content;
                        } else {
                            res.delta.content = '';
                        }

                        if (choice.delta?.images != undefined) {
                            res.delta.images = choice.delta?.images;
                            res.images = choice.delta?.images;
                        }

                        const toolCalls = choice.delta?.toolCalls || choice.delta?.tool_calls;
                        if (toolCalls != undefined) {
                            res.tool_calls = openai.mergeToolCalls(res.tool_calls, toolCalls);
                        }
                    } else if (data.error) {
                        fail(data.error.message);
                        throw new Error(JSON.stringify(data.error, null, 2));
                    }
                    if (callback && res) {
                        await callback(done, res, abort);
                    }
                });
                return res;
            }
        }

        const { agent, messages = [], temperature = 0, stream = false, ...rest } = chatBody;
        if (!stream) {
            const res = await openai.chat({
                messages,
                temperature,
                ...rest
            });
            let result;
            if (res.choices.length > 0) {
                result = { ...res.choices[0].message, finish_reason: res.choices[0].finish_reason };
            } else {
                result = {
                    content: '',
                };
            }
            if (callback && result) {
                await callback(true, result, null);
            }
            return result;
        } else {
            let res: any = { content: '', tool_calls: [] };
            let stopFn: any = null;
            await openai.chatStream({
                messages,
                temperature,
                stream,
                ...rest
            }, async (done: boolean, result: IChatResult, stop: any) => {
                if (!result) {
                    return callback(done, res, stop);
                }
                res = result
                if (typeof stop === 'function') {
                    stopFn = stop;
                }
                if (callback && result) {
                    await callback(done, result, stop);
                }
            });
            if (callback && res) {
                await callback(true, res, stopFn);
            }
            return res;
        }
    };
    generateImages = async (body: IGetImagesOptions) => {
        const config = await getCurrentModelConfig();
        const { apiKey } = config;

        if (!apiKey) {
            // Forward the selected model's source so the desk server's
            // enterprise image fallback targets the RIGHT enterprise server
            // ("local" means: stay local — never borrow another server's models).
            const sourceId = (config as any)?.sourceId;
            return api.generateImages(sourceId ? { ...body, sourceId } : body);
        }
        return openai.generateImages(body);
    };
    addModel = (value: { id?: string, model: string, provider?: string, baseUrl?: string }, config?: { useLocalScope?: boolean }) => {
        return api.addModel(value, config);
    };
    getModels = (config?: { useLocalScope?: boolean; readCache?: boolean }) => {
        return api.getModels({}, config);
    };
    removeModel = (id: string, config?: { useLocalScope?: boolean }) => {
        return api.removeModel({ id }, config);
    };
}

export default new GptServiceMock();