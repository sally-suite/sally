import { FastifyInstance } from 'fastify';
import { IChatRequest } from '../types/chat';
import { chatProxy, chatStreamProxy, calculateTokens } from '../llm/chat_proxy';
import { getModelConfig } from '../service/model';
import { mergeModelParams, sanitizeMessagesForSelfHosted, getGlobalModelConfig } from '../service/model-config';
import { getOpenaiInstance } from '../service/openai';
import { buildModelOptions } from '../llm/model-config';
import { buildCorsHeaders } from '../utils/cors';
import { recordUsage } from '../service/usage';
import { recordLlmCall } from '../service/llm-call';
import { recordErrorLog } from '../service/error-log';
import { FastifyReply } from 'fastify';

/**
 * 上游 LLM 调用失败的上报。SDK 抛出的异常（401 apiKey 无效等）在流式路径
 * 被 chatStreamProxy 转成普通 SSE 流（HTTP 200），非流式路径被 chatProxy
 * 包装成 { error: { message } } 正常返回——两种情况都不会走全局 onResponse
 * Hook（状态码 < 500），必须在这里显式记录。
 */
function reportUpstreamError(
  request: any,
  reply: FastifyReply,
  err: any,
  meta: { sessionId?: string; source?: string; agent?: string; model: string; provider?: string; messages?: any; stream: boolean; baseUrl?: string }
) {
  const message = err?.message || String(err);
  const statusCode = (err?.status as number) || (err?.statusCode as number) || 502;
  // 把 baseUrl 附加到错误信息：Connection error 类网络问题时，
  // 错误日志里能直接看出连的是哪个地址
  const messageWithBase = meta.baseUrl
    ? `${message} (baseUrl: ${meta.baseUrl})`
    : message;
  recordErrorLog({
    requestId: request.id,
    email: request.userEmail || '',
    method: request.method,
    path: request.url.split('?')[0],
    statusCode,
    error: err,
    requestBody: request.body,
  });
  recordLlmCall({
    sessionId: meta.sessionId,
    email: request.userEmail || '',
    source: meta.source,
    agent: meta.agent,
    model: meta.model,
    provider: meta.provider,
    request: meta.messages,
    response: messageWithBase,
    status: 'error',
    stream: meta.stream,
  });
  void reply; // 保留签名以便后续需要写响应头时扩展
}

/**
 * Forward a ReadableStream to Fastify reply (for SSE streaming)
 *
 * NOTE: this hijacks the reply and writes headers via reply.raw.writeHead(),
 * which bypasses the @fastify/cors plugin, so CORS headers are added manually.
 */
async function forwardStream(webResponse: Response, reply: any, request: any) {
  const reader = webResponse.body?.getReader();
  if (!reader) {
    return reply.status(500).send({ error: 'Failed to create stream' });
  }

  reply.raw.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    ...buildCorsHeaders(request),
  });

  const pump = async () => {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          reply.raw.end();
          break;
        }
        reply.raw.write(value);
      }
    } catch (err) {
      // 流式传输中断（客户端断开 / 上游断流）。reply 已 hijack，
      // onResponse Hook 拿不到 5xx 状态码，这里手动记录。
      recordErrorLog({
        requestId: request.id,
        email: request.userEmail || '',
        method: request.method,
        path: request.url.split('?')[0],
        statusCode: 502,
        error: err,
      });
      console.error('Stream error:', err);
      reply.raw.end();
    }
  };

  pump();
  return reply.hijack();
}

export async function chatProxyRoutes(fastify: FastifyInstance) {
  // POST /api/chat_proxy
  fastify.post('/chat_proxy', async (request, reply) => {
    const body = request.body as any;
    const {
      agent, messages, model, provider, tools, temperature, max_tokens, stream, response_format, enable_thinking, reasoning_effort, sessionId, source, ...rest
    } = body as IChatRequest;

    try {
    // Self-hosted build: always use locally configured providers/models.
    const config = await getModelConfig(provider, model);
    const openaiInstance = await getOpenaiInstance(config.apiKey, config.baseUrl);

    // Merge client-sent params with the admin global config (model_configs).
    // Priority: locked → admin overrides; otherwise client params win with
    // max_tokens clamped to the admin cap; built-in defaults as final fallback.
    // 全局配置只取一次：参数合并与私有部署兼容开关都从它读取。
    const globalConfig = await getGlobalModelConfig(provider, model);
    const effectiveParams = mergeModelParams(globalConfig, {
      temperature,
      max_tokens,
      enable_thinking,
      reasoning_effort,
    });

    // 根据 provider 和 model 构建最终请求参数（处理 enable_thinking、reasoning_effort 等差异）
    const selfHostedCompat = globalConfig?.self_hosted_compat === true;
    const modelOptions = buildModelOptions(provider, model, effectiveParams, { selfHostedCompat });
    // 私有部署（vLLM/sglang 等）对未知消息字段严格校验，剔除 reasoning_content 等
    const upstreamMessages = selfHostedCompat ? sanitizeMessagesForSelfHosted(messages) : messages;
    // tools can not be empty array []
    if (stream) {
      // chatStreamProxy returns a Web API Response with a ReadableStream
      const webResponse = await chatStreamProxy(
        { messages: upstreamMessages, model, tools, response_format, ...modelOptions } as IChatRequest,
        openaiInstance,
        (usage, latencyMs, outputMessage) => {
          recordUsage({
            email: request.userEmail || '',
            provider,
            model,
            agent,
            promptTokens: usage?.prompt_tokens,
            completionTokens: usage?.completion_tokens,
            totalTokens: usage?.total_tokens,
            latencyMs,
            stream: true,
          });
          recordLlmCall({
            sessionId,
            email: request.userEmail || '',
            source,
            agent,
            model,
            provider,
            request: messages,
            // Full assistant message incl. tool_calls / reasoning_content.
            response: outputMessage,
            promptTokens: usage?.prompt_tokens,
            completionTokens: usage?.completion_tokens,
            totalTokens: usage?.total_tokens,
            latencyMs,
            stream: true,
          });
        },
        // 上游流式调用失败（401/404/5xx 等）：chatStreamProxy 会把异常转成
        // 普通 SSE 流返回（HTTP 200），必须通过 onError 显式上报。
        (err) => reportUpstreamError(request, reply, err, { sessionId, source, agent, model, provider, messages, stream: true, baseUrl: config.baseUrl })
      );

      return forwardStream(webResponse, reply, request);
    }

    const startTime = Date.now();
    const result = await chatProxy(
      { messages: upstreamMessages, model, tools, response_format, ...modelOptions } as IChatRequest,
      openaiInstance
    );

    // Record token usage (skip when the upstream returned an error envelope).
    if (!result?.error?.message) {
      // Fallback: some gateways strip the usage field from non-stream
      // responses — estimate locally so usage stats are not 0.
      const usage = result?.usage?.total_tokens
        ? result.usage
        : (() => {
            try {
              const est = calculateTokens(
                { messages: upstreamMessages, model, tools, response_format, ...modelOptions } as IChatRequest
              ).calculateOutput(
                result?.choices?.[0]?.message?.tool_calls
                  ? `${result?.choices?.[0]?.message?.content || ''}${JSON.stringify(result.choices[0].message.tool_calls)}`
                  : result?.choices?.[0]?.message?.content || ''
              );
              return {
                prompt_tokens: est.inputTokens,
                completion_tokens: est.outputTokens,
                total_tokens: est.totalTokens,
                estimated: true,
              };
            } catch {
              return result?.usage;
            }
          })();
      recordUsage({
        email: request.userEmail || '',
        provider,
        model,
        agent,
        promptTokens: usage?.prompt_tokens,
        completionTokens: usage?.completion_tokens,
        totalTokens: usage?.total_tokens,
        latencyMs: Date.now() - startTime,
        stream: false,
      });
      recordLlmCall({
        sessionId,
        email: request.userEmail || '',
        source,
        agent,
        model,
        provider,
        request: messages,
        // Full assistant message incl. tool_calls / reasoning_content / finish_reason.
        response: {
          ...result?.choices?.[0]?.message,
          finish_reason: result?.choices?.[0]?.finish_reason,
        },
        promptTokens: usage?.prompt_tokens,
        completionTokens: usage?.completion_tokens,
        totalTokens: usage?.total_tokens,
        latencyMs: Date.now() - startTime,
        stream: false,
      });
    }

    // 上游可能不抛异常而是返回错误 envelope（如网关 200 + { error }），
    // 此时无法进入下方 catch，必须在这里显式上报。
    if (result?.error?.message) {
      reportUpstreamError(request, reply, new Error(result.error.message), {
        sessionId, source, agent, model, provider, messages, stream: false, baseUrl: config.baseUrl,
      });
    }

    return result;
    } catch (err: any) {
      // LLM 调用失败（模型配置缺失 / apiKey 无效 / baseUrl 错误 / 上游报错）。
      // 记录失败调用，管理后台会话详情中可直接看到失败原因；随后继续抛出，
      // 由全局 setErrorHandler 返回带 requestId 的 500。
      recordLlmCall({
        sessionId,
        email: request.userEmail || '',
        source,
        agent,
        model,
        provider,
        request: messages,
        response: err?.message || String(err),
        status: 'error',
        stream: !!stream,
      });
      throw err;
    }
  });

  // GET /api/chat_proxy
  fastify.get('/chat_proxy', async () => {
    return { code: 0, data: '', message: '' };
  });
}
