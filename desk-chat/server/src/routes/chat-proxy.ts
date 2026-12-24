import { FastifyInstance } from 'fastify';
import { IChatRequest } from '../types/chat';
import { chatProxy, chatStreamProxy, calculateTokens } from '../llm/chat_proxy';
import { recordUsage } from '../service/usage';
import { recordErrorLog } from '../service/error-log';
import { getModelConfig } from '../service/model';
import { getOpenaiInstance } from '../service/openai';
import { buildModelOptions } from '../llm/model-config';
import { buildPassthroughHeaders } from '../llm/passthrough-headers';
import { hasToken, proxyToSally, proxyToSallyStream, getCachedUserState } from '../service/online-auth';
import { resolveSource } from '../service/sources';
import { buildCorsHeaders } from '../utils/cors';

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
        email: (request as any).userEmail || '',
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

/**
 * Proxy chat request to the online sally.bot service
 * For streaming (stream: true), returns a ReadableStream Response.
 * For non-streaming, returns the parsed JSON data.
 */
async function proxyToSallyChat(body: any) {
  const { messages, model, stream, tools, temperature, max_tokens, response_format, enable_thinking, reasoning_effort } = body;
  const userState = await getCachedUserState();
  const version = userState?.version || '';
  const email = userState?.email || '';
  const requestBody = {
    messages,
    model,
    stream,
    tools: (tools && tools.length > 0) ? tools : undefined,
    temperature,
    max_tokens,
    response_format,
    enable_thinking,
    reasoning_effort
  };
  const opts = { headers: { email, version } };

  if (stream) {
    // For streaming, get a raw Response with ReadableStream
    return proxyToSallyStream('/api/chat_proxy', { body: requestBody, ...opts });
  }

  // For non-streaming, use proxyToSally which returns parsed JSON from the Sally API
  // The online /api/chat_proxy returns raw OpenAI-format JSON (not wrapped in {code, data})
  const result = await proxyToSally('/api/chat_proxy', { body: requestBody, ...opts });
  return result;
}

/**
 * Proxy chat request to a connected enterprise source's /api/chat_proxy.
 * Mirror of proxyToSallyChat with per-source baseUrl + Bearer credential.
 */
async function proxyToEnterpriseChat(source: { baseUrl: string; credential: string }, body: any) {
  const { messages, model, stream, tools, temperature, max_tokens, response_format, enable_thinking, reasoning_effort, provider } = body;
  const requestBody = {
    messages,
    model,
    provider,
    stream,
    stream_options: stream ? { include_usage: true } : undefined,
    tools: (tools && tools.length > 0) ? tools : undefined,
    temperature,
    max_tokens,
    response_format,
    enable_thinking,
    reasoning_effort,
  };
  return fetch(`${source.baseUrl.replace(/\/+$/, '')}/api/chat_proxy`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${source.credential}`,
    },
    body: JSON.stringify(requestBody),
  });
}

export async function chatProxyRoutes(fastify: FastifyInstance) {
  // POST /api/chat_proxy
  fastify.post('/chat_proxy', async (request, reply) => {
    const body = request.body as any;
    const {
      agent, messages, model, provider, tools, temperature, max_tokens, stream, response_format, enable_thinking, reasoning_effort,sessionId, source, ...rest
    } = body as IChatRequest;

    // Enterprise source routing (must precede the provider check — an
    // enterprise model may itself carry provider 'sally' on the far side).
    const sourceId = (body as any)?.sourceId;
    if (sourceId && sourceId !== 'local' && sourceId !== 'sally') {
      const resolved = await resolveSource(sourceId);
      if (!resolved || resolved.kind !== 'enterprise') {
        return reply.code(400).send({ code: 400, message: `unknown model source "${sourceId}"` });
      }
      if (stream) {
        const entResp = await proxyToEnterpriseChat(resolved, body);
        if (!entResp.ok || !entResp.body) {
          const text = await entResp.text().catch(() => '');
          return reply.code(502).send({ code: 502, message: `enterprise proxy error ${entResp.status}: ${text.slice(0, 500)}` });
        }
        return forwardStream(entResp as unknown as Response, reply, request);
      }
      const entResp = await proxyToEnterpriseChat(resolved, body);
      if (!entResp.ok) {
        const text = await entResp.text().catch(() => '');
        return reply.code(502).send({ code: 502, message: `enterprise proxy error ${entResp.status}: ${text.slice(0, 500)}` });
      }
      return await entResp.json();
    }

    // If provider is 'sally', proxy to the online sally.bot service
    if (provider === 'sally' || provider === 'online') {
      const online = await hasToken();
      if (!online) {
        return reply.code(401).send({ code: 401, message: 'No online activation token found. Please activate online first.' });
      }

      if (stream) {
        // For streaming, proxyToSallyChat returns a raw Response object
        const sallyResp = await proxyToSallyChat({ messages, model, stream, tools, temperature, max_tokens, response_format, enable_thinking, reasoning_effort });
        return forwardStream(sallyResp as Response, reply, request);
      }

      // For non-streaming, proxyToSallyChat returns the parsed result
      const result = await proxyToSallyChat({ messages, model, stream, tools, temperature, max_tokens, response_format, enable_thinking, reasoning_effort });
      return result;
    }

    // Standard flow: use locally configured provider/model
    const config = await getModelConfig(provider, model);
    const openaiInstance = await getOpenaiInstance(config.apiKey, config.baseUrl);

    // 根据 provider 和 model 构建最终请求参数（处理 enable_thinking、reasoning_effort 等差异）
    const modelOptions = buildModelOptions(provider, model, {
      temperature,
      max_tokens,
      enable_thinking,
      reasoning_effort,
    });

    // 根据 provider 配置（extraHeaders 白名单）将前端字段透传为目标 API 的自定义 header
    // 例如 opencode-go: sessionId -> x-opencode-session
    const passthroughHeaders = buildPassthroughHeaders(provider, { sessionId, ...rest });

    // usage 记录的用户标识：优先取在线激活账号的 email
    const userState = await getCachedUserState();
    const usageEmail = userState?.email || '';

    // tools can not be empty array []
    if (stream) {
      // chatStreamProxy returns a Web API Response with a ReadableStream
      const webResponse = await chatStreamProxy(
        { messages, model, tools, response_format, ...modelOptions } as IChatRequest,
        openaiInstance,
        { headers: passthroughHeaders },
        // 流结束回调：记录 token 用量（usage 由上游返回，缺失时 chat_proxy 内部本地估算）
        (usage, latencyMs) => {
          recordUsage({
            email: usageEmail,
            provider,
            model,
            agent,
            promptTokens: usage?.prompt_tokens,
            completionTokens: usage?.completion_tokens,
            totalTokens: usage?.total_tokens,
            latencyMs,
            stream: true,
          });
        },
        // 上游流式调用失败（401/404/5xx 等）：chatStreamProxy 会把异常转成
        // 普通 SSE 流返回（HTTP 200），这里记录为 error 状态的 usage。
        () => {
          recordUsage({
            email: usageEmail,
            provider,
            model,
            agent,
            stream: true,
            status: 'error',
          });
          // 同步写入错误日志（HTTP 200 SSE 包裹的上游失败，错误钩子捕获不到）
          recordErrorLog({
            requestId: request.id,
            email: usageEmail,
            method: request.method,
            path: request.url.split('?')[0],
            statusCode: 502,
            error: new Error(`Upstream streaming request failed (provider: ${provider}, model: ${model})`),
            requestBody: { messages, model, provider, agent, stream: true },
          });
        }
      );

      return forwardStream(webResponse, reply, request);
    }

    const startTime = Date.now();
    const result = await chatProxy(
      { messages, model, tools, response_format, ...modelOptions } as IChatRequest,
      openaiInstance,
      { headers: passthroughHeaders }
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
                { messages, model, tools, response_format, ...modelOptions } as IChatRequest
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
        email: usageEmail,
        provider,
        model,
        agent,
        promptTokens: usage?.prompt_tokens,
        completionTokens: usage?.completion_tokens,
        totalTokens: usage?.total_tokens,
        latencyMs: Date.now() - startTime,
        stream: false,
      });
    } else {
      recordUsage({
        email: usageEmail,
        provider,
        model,
        agent,
        latencyMs: Date.now() - startTime,
        stream: false,
        status: 'error',
      });
      // 上游返回错误 envelope（HTTP 200 包裹），错误钩子捕获不到，手动记录
      recordErrorLog({
        requestId: request.id,
        email: usageEmail,
        method: request.method,
        path: request.url.split('?')[0],
        statusCode: (result?.error?.status as number) || 500,
        error: new Error(result?.error?.message || 'Upstream chat request failed'),
        requestBody: { messages, model, provider, agent, stream: false },
      });
    }

    return result;
  });

  // GET /api/chat_proxy
  fastify.get('/chat_proxy', async () => {
    return { code: 0, data: '', message: '' };
  });
}
