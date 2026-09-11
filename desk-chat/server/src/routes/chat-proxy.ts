import { FastifyInstance } from 'fastify';
import { IChatRequest } from '../types/chat';
import { chatProxy, chatStreamProxy } from '../llm/chat_proxy';
import { getModelConfig } from '../service/model';
import { getOpenaiInstance } from '../service/openai';
import { buildModelOptions } from '../llm/model-config';
import { buildPassthroughHeaders } from '../llm/passthrough-headers';
import { hasToken, proxyToSally, proxyToSallyStream, getCachedUserState } from '../service/online-auth';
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

export async function chatProxyRoutes(fastify: FastifyInstance) {
  // POST /api/chat_proxy
  fastify.post('/chat_proxy', async (request, reply) => {
    const body = request.body as any;
    const {
      agent, messages, model, provider, tools, temperature, max_tokens, stream, response_format, enable_thinking, reasoning_effort,sessionId, source, ...rest
    } = body as IChatRequest;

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

    // tools can not be empty array []
    if (stream) {
      // chatStreamProxy returns a Web API Response with a ReadableStream
      const webResponse = await chatStreamProxy(
        { messages, model, tools, response_format, ...modelOptions } as IChatRequest,
        openaiInstance,
        { headers: passthroughHeaders }
      );

      return forwardStream(webResponse, reply, request);
    }

    const result = await chatProxy(
      { messages, model, tools, response_format, ...modelOptions } as IChatRequest,
      openaiInstance,
      { headers: passthroughHeaders }
    );

    return result;
  });

  // GET /api/chat_proxy
  fastify.get('/chat_proxy', async () => {
    return { code: 0, data: '', message: '' };
  });
}
