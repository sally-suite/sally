import { FastifyInstance } from 'fastify';
import {
    ImageModelCapabilityError,
    resolveImageModel,
} from '../service/image-model';
import { dispatchImageGeneration } from '../llm/image/dispatch';
import { buildImageEditPromptForApi } from '../llm/image/edit-prompt';
import {
    generateImagesViaEnterprise,
    resolveEnterpriseImageTarget,
} from '../service/image-generation-proxy';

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

    // 门控与 chat_proxy 一致：仅要求登录态（Sally license 或企业会话），
    // 不再做版本区分；能力门控是本机已配置生图模型。本地模型没有对应生图
    // 模型时直接报错，只有聊天模型属于某台 enterprise 服务器时才借用它的生图接口。
    const isEdit = Array.isArray(images) && images.length > 0;
    const promptForApi = isEdit ? buildImageEditPromptForApi(String(prompt)) : String(prompt);

    let cfg;
    try {
      cfg = await resolveImageModel(requestedModel, isEdit);
    } catch (err: any) {
      // 本地没有满足能力的生图模型：仅当本轮聊天模型属于某台 enterprise
      // 服务器（body.sourceId = ent:...）时才借用那台服务器的生图接口；
      // 本地/在线模型不跨服务器。
      if (err instanceof ImageModelCapabilityError) {
        const target = await resolveEnterpriseImageTarget(body?.sourceId);
        if (target) {
          try {
            return await generateImagesViaEnterprise({
              model: requestedModel,
              prompt: promptForApi,
              n,
              size,
              quality,
              style,
              response_format,
              images,
              sourceId: body?.sourceId,
            });
          } catch (e: any) {
            return { code: -1, data: {}, message: e?.message || 'Enterprise image generation failed' };
          }
        }
        const payload: any = { code: -1, data: {}, message: err.message };
        if (err.suggestedModel) {
          payload.suggestedModel = err.suggestedModel;
        } else if (body?.sourceId !== 'local' && body?.sourceId !== 'sally') {
          payload.message +=
            ' Or sign in to a remote server (Settings → Remote server) to use its image models.';
        }
        return payload;
      }
      return { code: -1, data: {}, message: err.message };
    }

    try {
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
      return { code: -1, data: {}, message: err.message };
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