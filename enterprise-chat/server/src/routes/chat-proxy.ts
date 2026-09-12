import { FastifyInstance } from 'fastify';
import { IChatRequest } from '../types/chat';
import { chatProxy, chatStreamProxy, calculateTokens } from '../llm/chat_proxy';
import { getModelConfig } from '../service/model';
import { getEffectiveModelParams } from '../service/model-config';
import { getOpenaiInstance } from '../service/openai';
import { buildModelOptions } from '../llm/model-config';
import { buildCorsHeaders } from '../utils/cors';
import { recordUsage } from '../service/usage';
import { recordLlmCall } from '../service/llm-call';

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

export async function chatProxyRoutes(fastify: FastifyInstance) {
  // POST /api/chat_proxy
  fastify.post('/chat_proxy', async (request, reply) => {
    const body = request.body as any;
    const {
      agent, messages, model, provider, tools, temperature, max_tokens, stream, response_format, enable_thinking, reasoning_effort, sessionId, source, ...rest
    } = body as IChatRequest;

    // Self-hosted build: always use locally configured providers/models.
    const config = await getModelConfig(provider, model);
    const openaiInstance = await getOpenaiInstance(config.apiKey, config.baseUrl);

    // Merge client-sent params with the admin global config (model_configs).
    // Priority: locked → admin overrides; otherwise client params win with
    // max_tokens clamped to the admin cap; built-in defaults as final fallback.
    const effectiveParams = await getEffectiveModelParams(provider, model, {
      temperature,
      max_tokens,
      enable_thinking,
      reasoning_effort,
    });

    // 根据 provider 和 model 构建最终请求参数（处理 enable_thinking、reasoning_effort 等差异）
    const modelOptions = buildModelOptions(provider, model, effectiveParams);
    // tools can not be empty array []
    if (stream) {
      // chatStreamProxy returns a Web API Response with a ReadableStream
      const webResponse = await chatStreamProxy(
        { messages, model, tools, response_format, ...modelOptions } as IChatRequest,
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
        }
      );

      return forwardStream(webResponse, reply, request);
    }

    const startTime = Date.now();
    const result = await chatProxy(
      { messages, model, tools, response_format, ...modelOptions } as IChatRequest,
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
        // Full assistant message incl. tool_calls / reasoning_content.
        response: result?.choices?.[0]?.message ?? null,
        promptTokens: usage?.prompt_tokens,
        completionTokens: usage?.completion_tokens,
        totalTokens: usage?.total_tokens,
        latencyMs: Date.now() - startTime,
        stream: false,
      });
    }

    return result;
  });

  // GET /api/chat_proxy
  fastify.get('/chat_proxy', async () => {
    return { code: 0, data: '', message: '' };
  });
}
