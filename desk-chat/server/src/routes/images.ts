import { FastifyInstance } from 'fastify';
import { ErrorInfo } from '../constants/error';
import {
    ImageModelCapabilityError,
    resolveImageModel,
} from '../service/image-model';
import { dispatchImageGeneration } from '../llm/image/dispatch';

export async function imagesRoutes(fastify: FastifyInstance) {
  fastify.post('/generations', async (request) => {
    const version = request.userVersion;
    const body = request.body as any;
    const {
        model: requestedModel,
        prompt = '',
        n = 1,
        size = '1024x1024',
        quality = 'standard',
        response_format = 'b64_json',
        style = 'vivid',
        images,
    } = body;

    if (version !== 'pro') {
      return { code: -1, data: '', message: ErrorInfo.VersionNotSupport };
    }

    const isEdit = Array.isArray(images) && images.length > 0;

    try {
      const cfg = await resolveImageModel(requestedModel, isEdit);
      const mergedBody = {
        ...body,
        model: cfg.model,
        prompt,
        n,
        size,
        quality,
        style,
        response_format,
        images,
      };
      const result = await dispatchImageGeneration(cfg, mergedBody, isEdit ? 'edit' : 'generate');
      return { code: 0, data: result, message: '' };
    } catch (err: any) {
      const payload: any = { code: -1, data: {}, message: err.message };
      if (err instanceof ImageModelCapabilityError && err.suggestedModel) {
        payload.suggestedModel = err.suggestedModel;
      }
      return payload;
    }
  });

  fastify.get('/generations', async () => ({ code: 0, data: '', message: '' }));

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