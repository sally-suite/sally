import { FastifyInstance } from 'fastify';
import { IChatRequest } from '../types/chat';
import { chatProxy, chatStreamProxy } from '../llm/chat_proxy';
import { getModelConfig } from '../service/model';
import { getOpenaiInstance } from '../service/openai';
import { buildModelOptions } from '../llm/model-config';

export async function chatProxyRoutes(fastify: FastifyInstance) {
  // POST /api/chat_proxy
  fastify.post('/chat_proxy', async (request, reply) => {
    const body = request.body as any;

    const {
      agent, messages, model, provider, tools, temperature, max_tokens, stream, response_format, enable_thinking, ...rest
    } = body as IChatRequest;

    const config = await getModelConfig(provider, model);
    const openaiInstance = await getOpenaiInstance(config.apiKey, config.baseUrl);

    // 根据 provider 和 model 构建最终请求参数（处理 enable_thinking 等差异）
    const modelOptions = buildModelOptions(provider, model, {
      temperature,
      max_tokens,
      enable_thinking,
    });
    console.log('modelOptions', modelOptions);

    // tools can not be empty array []
    if (stream) {
      // chatStreamProxy returns a Web API Response with a ReadableStream
      const webResponse = await chatStreamProxy(
        { messages, model, tools, response_format, ...modelOptions } as IChatRequest,
        openaiInstance
      );

      // Forward the stream to Fastify reply
      const reader = webResponse.body?.getReader();
      if (!reader) {
        return reply.status(500).send({ error: 'Failed to create stream' });
      }

      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });

      const pump = async () => {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            reply.raw.end();
            break;
          }
          reply.raw.write(value);
        }
      };

      pump().catch((err) => {
        console.error('Stream error:', err);
        reply.raw.end();
      });

      // Don't send a response from the handler - we handle it manually
      return reply.hijack();
    }

    const result = await chatProxy(
      { messages, model, tools, response_format, ...modelOptions } as IChatRequest,
      openaiInstance
    );

    return result;
  });

  // GET /api/chat_proxy
  fastify.get('/chat_proxy', async () => {
    return { code: 0, data: '', message: '' };
  });
}
