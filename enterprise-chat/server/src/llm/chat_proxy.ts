
import { IChatRequest } from "../types/chat";
import { encodingForModel } from "js-tiktoken";
import OpenAI from "openai";


export async function chatProxy({ messages, model, ...rest }: IChatRequest, openai: OpenAI) {

    const result = await openai.chat.completions.create({
        model,
        messages,
        ...rest
    } as any) as any;

    if (result?.error?.message) {
        return {
            error: {
                message: result.error?.message
            }
        }
    }
    return result;
}

export interface TokenCount {
    inputTokens: number;
    outputTokens: number;
    totalTokens?: number;
}

export function calculateTokens(request: IChatRequest): {
    calculateOutput: (output: string) => TokenCount;
    inputTokens: number;
} {
    const encoder = encodingForModel('gpt-4o');

    let tokenCount = {
        inputTokens: 0,
        outputTokens: 0
    };

    // 处理messages
    for (const message of request.messages) {
        // 每条消息的基础token数
        tokenCount.inputTokens += 3;

        // 计算role的token
        tokenCount.inputTokens += encoder.encode(message.role).length;

        // 计算content的token
        if (message.content && typeof message.content == 'string') {
            tokenCount.inputTokens += encoder.encode(message.content).length;
        }

        // 计算name的token（如果存在）
        if (message.name) {
            tokenCount.inputTokens += encoder.encode(message.name).length;
        }

        // 处理tool_calls相关的token
        if (message.tool_calls) {
            // 添加tool_calls标识符的token
            tokenCount.inputTokens += encoder.encode('tool_calls').length;

            for (const tool_call of message.tool_calls) {
                if (typeof tool_call === 'object') {
                    // 计算tool_call的所有属性的token
                    tokenCount.inputTokens += encoder.encode(JSON.stringify(tool_call)).length;
                }
            }
        }
    }

    // 处理functions（如果存在）
    if (request.functions) {
        tokenCount.inputTokens += encoder.encode('functions').length;
        for (const func of request.functions) {
            tokenCount.inputTokens += encoder.encode(JSON.stringify(func)).length;
        }
    }

    // 处理tools（如果存在）
    if (request.tools) {
        tokenCount.inputTokens += encoder.encode('tools').length;
        for (const tool of request.tools) {
            tokenCount.inputTokens += encoder.encode(JSON.stringify(tool)).length;
        }
    }

    // 处理response_format（如果存在）
    if (request.response_format) {
        tokenCount.inputTokens += encoder.encode(JSON.stringify(request.response_format)).length;
    }

    // 结束token
    tokenCount.inputTokens += 3;

    return {
        calculateOutput: (output: string) => {
            tokenCount.outputTokens = encoder.encode(output).length;

            return {
                inputTokens: tokenCount.inputTokens,
                outputTokens: tokenCount.outputTokens,
                totalTokens: tokenCount.inputTokens + tokenCount.outputTokens
            };
        },
        inputTokens: tokenCount.inputTokens
    };
}

/**
 * Local usage estimation fallback (used when the upstream does not report
 * usage). Input tokens cover messages + tools + response_format; output
 * tokens cover the accumulated text and merged tool-call arguments.
 */
function estimateUsage(request: IChatRequest, outputContent: string, toolCalls?: any): TokenCount | null {
    try {
        const counter = calculateTokens(request);
        const outputForCount = toolCalls?.length
            ? `${outputContent || ''}${JSON.stringify(toolCalls)}`
            : outputContent || '';
        return counter.calculateOutput(outputForCount);
    } catch {
        // encodingForModel can fail for unexpected inputs — never break the stream.
        return null;
    }
}

export async function chatStreamProxy(
  { messages, model, ...rest }: IChatRequest,
  openai: OpenAI,
  onComplete?: (usage: any, latencyMs: number, outputMessage: any) => void,
  onError?: (err: Error) => void
) {
    try {
        // console.log(messages, model, rest)
        // const openai = client;
        // 计算输入token
        // const tokenCounter = calculateTokens({ messages, model, ...rest });
        const startedAt = Date.now();
        let outputContent = '';
        // Accumulate tool-call deltas (merged by index) so the recorded
        // assistant message keeps the full tool_calls payload.
        const toolCallMap: Record<number, any> = [];
        // Ask the upstream to include usage in the final streamed chunk.
        // Some OpenAI-compatible gateways reject the unknown `stream_options`
        // parameter — retry once without it in that case.
        const createParams = {
            model,
            messages,
            ...rest,
            stream: true,
            stream_options: { include_usage: true },
        } as any;
        let events: any;
        try {
            events = await openai.chat.completions.create(createParams) as any;
        } catch (err: any) {
            if (createParams.stream_options && /stream_options|include_usage|unknown (parameter|field)|unrecognized/i.test(err?.message || '')) {
                delete createParams.stream_options;
                events = await openai.chat.completions.create(createParams) as any;
            } else {
                throw err;
            }
        }

        const textEncoder = new TextEncoder();

        const stream = new ReadableStream({
            async start(controller) {
                let useage;
                // 记录最后一次非空的 finish_reason（length=截断 / tool_calls / stop），
                // 随 outputMessage 落库到 session_llm_calls，便于诊断截断问题
                let lastFinishReason: string | undefined;
                for await (const event of events) {
                    // console.log(event.usage)
                    // console.log(event)
                    controller.enqueue(textEncoder.encode(`\n`));
                    const choices = []
                    for (const choice of event.choices) {
                        // 累积输出内容以计算token
                        if (choice.delta?.content) {
                            outputContent += choice.delta.content;
                        }
                        if (Array.isArray(choice.delta?.tool_calls)) {
                            for (const tc of choice.delta.tool_calls) {
                                const idx = tc.index ?? 0;
                                if (!toolCallMap[idx]) {
                                    toolCallMap[idx] = { id: tc.id || '', type: tc.type || 'function', function: { name: '', arguments: '' } };
                                }
                                if (tc.id) toolCallMap[idx].id = tc.id;
                                if (tc.type) toolCallMap[idx].type = tc.type;
                                if (tc.function?.name) toolCallMap[idx].function.name = tc.function.name;
                                if (tc.function?.arguments) toolCallMap[idx].function.arguments += tc.function.arguments;
                            }
                        }
                        if (choice.finish_reason) {
                            lastFinishReason = choice.finish_reason;
                        }
                        choices.push({
                            index: choice.index,
                            delta: choice.delta,
                            message: choice.message,
                            finish_reason: choice.finish_reason
                        });
                    }
                    const data = textEncoder.encode(`data:${JSON.stringify({
                        choices: choices,
                        usage: event.usage
                    })}`);

                    if (event.usage) {
                        useage = event.usage;
                    }
                    controller.enqueue(data);
                    controller.enqueue(textEncoder.encode(`\n`));
                }

                if (onComplete) {
                    try {
                        const toolCalls = Object.keys(toolCallMap).length ? toolCallMap : undefined;
                        let usage = useage;
                        // Fallback: some providers never return usage even with
                        // include_usage — estimate locally with tiktoken so the
                        // usage dashboard is not stuck at 0.
                        if (!usage?.total_tokens) {
                            const estimated = estimateUsage({ messages, model, ...rest }, outputContent, toolCalls);
                            if (estimated) {
                                usage = {
                                    prompt_tokens: estimated.inputTokens,
                                    completion_tokens: estimated.outputTokens,
                                    total_tokens: estimated.totalTokens,
                                    estimated: true,
                                };
                            }
                        }
                        onComplete(usage, Date.now() - startedAt, {
                            role: 'assistant',
                            content: outputContent || '',
                            ...(toolCalls ? { tool_calls: toolCalls } : {}),
                            ...(lastFinishReason ? { finish_reason: lastFinishReason } : {}),
                        });
                    } catch (err) {
                        console.error('Usage onComplete error:', err);
                    }
                }

                controller.enqueue(textEncoder.encode(`\n`));
                const done = textEncoder.encode(`[DONE]`);
                controller.enqueue(done);
                controller.enqueue(textEncoder.encode(`\n`));
                controller.close();

            },
        })
        return new Response(stream);
    } catch (e) {
        console.error(e);
        // 上游调用失败（401 apiKey 无效、404 模型不存在等）。SDK 抛出的
        // 异常在这里被吞掉并转成一条内容为错误文本的普通 SSE 流（HTTP 200），
        // 全局 onResponse Hook 收集不到，必须通过 onError 回调显式上报。
        if (onError) {
            try { onError(e instanceof Error ? e : new Error(String(e))); } catch { /* ignore */ }
        }
        const textEncoder = new TextEncoder();
        const stream = new ReadableStream({
            async start(controller) {
                const data = textEncoder.encode(`data:${JSON.stringify({
                    choices: [{
                        index: 0,
                        delta: {
                            role: 'assistant',
                            content: e.message
                        },
                    }],
                })}`);
                controller.enqueue(data);
                controller.enqueue(textEncoder.encode(`\n`));
                const done = textEncoder.encode(`[DONE]`);
                controller.enqueue(done);
                controller.enqueue(textEncoder.encode(`\n`));
                controller.close();
            },
        })
        return new Response(stream);

        // return NextResponse.json({
        //     choices: [{
        //         delta: {
        //             content: ErrorInfo.TokenNotEnough
        //         }
        //     }]
        // })
    }
}


export const responseByStream = (message: string) => {
    const textEncoder = new TextEncoder();
    const stream = new ReadableStream({
        async start(controller) {
            const data = textEncoder.encode(`data:${JSON.stringify({
                choices: [{
                    index: 0,
                    delta: {
                        role: 'assistant',
                        content: message
                    },
                }],
            })}`);
            controller.enqueue(data);
            controller.enqueue(textEncoder.encode(`\n`));
            const done = textEncoder.encode(`[DONE]`);
            controller.enqueue(done);
            controller.enqueue(textEncoder.encode(`\n`));
            controller.close();
        },
    })
    return new Response(stream);
}

export const whisper = async (second) => {

}

function mergeToolCalls(toToolCalls, fromToolCalls) {
    fromToolCalls.forEach(fromToolCall => {
        const matchingIndex = toToolCalls.findIndex(toToolCall => toToolCall.index === fromToolCall.index);

        if (matchingIndex !== -1) {
            // 合并已存在的 toolCall
            const toToolCall = toToolCalls[matchingIndex];

            // 合并 function 对象的属性，例如 arguments 和 name
            // 防护：vLLM 等实现的首个 delta 只有 id/name、没有 arguments 字段，
            // 直接 += 会拼出 "undefined{...}" 前缀，导致 JSON.parse 失败。
            Object.keys(fromToolCall.function).forEach(key => {
                toToolCall.function[key] = (toToolCall.function[key] ?? '') + fromToolCall.function[key];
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