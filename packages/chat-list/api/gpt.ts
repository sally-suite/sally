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
        // finish_reason === 'length' 时自动续传剩余内容。
        // 守卫：仅纯文本截断续传(tool_calls 的 arguments 断裂无法可靠拼接，
        // 保持返回 length，由上层解析失败后自愈)；最多续传 2 次；
        // auto_continue_on_length === false 时关闭。
        const MAX_CONTINUE = 2;
        const CONTINUE_PROMPT = 'Continue exactly from where the previous output stopped. Do not repeat any content already produced.';
        if (chatBody.auto_continue_on_length === false) {
            return await this.doChat(chatBody, callback);
        }
        // merged view：所有 pass 的回调都写入同一个累积结果，中间 pass 的
        // done 被抑制(否则插件每轮 finalize 气泡会产生新消息)，循环结束后
        // 由包装层统一发一次 done 收口，前端表现为同一个气泡持续追加。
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
            // 抑制中间 done：插件收到 done 会 finalize 当前气泡并重置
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
                // 简单重叠去重：续传片段开头若与已有内容末尾重复则裁掉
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
                    // 用去重后的 passContent 而非原始 result.content，避免模型
                    // 沿重复的尾部继续输出造成二次重复
                    { role: 'assistant', content: passContent || '' },
                    { role: 'user', content: CONTINUE_PROMPT }
                ];
            }
        } catch (e) {
            // 兜底：异常时也要让插件 finalize 气泡，避免卡在 processing
            console.error('[llm][auto-continue] error during continuation:', e);
            if (merged && callback) {
                await callback(true, merged, lastStop);
            }
            throw e;
        }
        // 统一最终收口：完整内容一次性交给插件 finalize 同一个气泡。
        // merged.content 已是 baseContent + 最后一轮内容（wrappedCallback 持续累积），
        // 不能回写 baseContent——它不含最后一轮（break 前未累加），回写会丢掉末段。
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
                        // 流结束后若仍有未拼装成功的残留行，说明最后一段数据
                        // （通常携带 finish_reason 和 tool_calls 收尾）被静默丢弃了
                        if (lastLine) {
                            console.warn('[llm] dropped unparseable tail line:', lastLine.slice(0, 200));
                        }
                        return callback(done, res, abort);
                    }
                    if (!line || line.includes('[DONE]')) {
                        // SSE 事件间的空行与 [DONE] 不能回调：res.delta.content
                        // 仍持有上一个 chunk，重发会导致下游把同一段内容重复插入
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
                        // 记录结束原因（length=截断 / tool_calls / stop），
                        // 用于诊断 tool_call arguments 被截断等问题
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