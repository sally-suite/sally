import { FastifyInstance } from 'fastify';
import { ErrorInfo } from '../constants/error';
import { generateImage } from '../llm/image_deepbricks';

export async function imagesRoutes(fastify: FastifyInstance) {
  // POST /api/images/generations
  fastify.post('/generations', async (request) => {
    const email = request.headers['email'] || '';
    const version = request.headers['version'] || '';
    const body = request.body as any;
    const { model = 'dall-e-3', prompt = '', n = 1, size = '1024x1024', quality = 'standard', response_format = 'b64_json', style = 'vivid' } = body;

    if (version !== 'pro') {
      return { code: -1, data: '', message: ErrorInfo.VersionNotSupport };
    }

    try {
      let result: any = {};
      if (!model || model === 'dall-e-3') {
        result = await generateImage({ model, prompt, n, size, quality, style, response_format });
      }
      return { code: 0, data: result, message: '' };
    } catch (err: any) {
      return { code: -1, data: {}, message: err.message };
    }
  });

  fastify.get('/generations', async () => ({ code: 0, data: '', message: '' }));

  // POST /api/images/proxy
  fastify.post('/proxy', async (request) => {
    const { url } = request.body as any;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error('Failed to fetch image');
    }
    const buffer = await response.arrayBuffer();
    return new Response(buffer, {
      headers: { 'Content-Type': response.headers.get('content-type') || 'image/png' },
    });
  });

  fastify.get('/proxy', async () => ({ code: 0, data: null, message: '' }));
}
