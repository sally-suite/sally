import { FastifyInstance } from 'fastify';
import {
    ImageModelCapabilityError,
    resolveImageModel,
} from '../service/image-model';
import { dispatchImageGeneration } from '../llm/image/dispatch';
import { buildImageEditPromptForApi } from '../llm/image/edit-prompt';
import { fetchImageSafe } from '../utils/ssrf-fetch';

export async function imagesRoutes(fastify: FastifyInstance) {
  fastify.post('/generations', async (request) => {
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

    // enterprise 无 Sally 式版本体系；实际门控是登录态 + Admin 已配置模型
    // （未配置时 resolveImageModel 抛 ImageModelCapabilityError 引导配置）。
    const isEdit = Array.isArray(images) && images.length > 0;
    const promptForApi = isEdit ? buildImageEditPromptForApi(String(prompt)) : String(prompt);

    try {
      const cfg = await resolveImageModel(requestedModel, isEdit);
      const mergedBody = {
        ...body,
        model: cfg.model,
        prompt: promptForApi,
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
    if (!url || typeof url !== 'string') {
      throw new Error('url is required');
    }
    const { buffer, contentType } = await fetchImageSafe(url);
    return new Response(buffer, {
      headers: { 'Content-Type': contentType },
    });
  });

  fastify.get('/proxy', async () => ({ code: 0, data: null, message: '' }));
}
