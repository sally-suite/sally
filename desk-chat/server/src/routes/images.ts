import { FastifyInstance } from 'fastify';
import {
    ImageModelCapabilityError,
    resolveImageModel,
} from '../service/image-model';
import { dispatchImageGeneration } from '../llm/image/dispatch';
import { buildImageEditPromptForApi } from '../llm/image/edit-prompt';
import { getEnterpriseSession } from '../service/enterprise-auth';
import { resolveSource } from '../service/sources';

const ENTERPRISE_IMAGE_TIMEOUT_MS = 120_000;

interface EnterpriseImageTarget {
    baseUrl: string;
    token: string;
}

/**
 * Where the enterprise image fallback goes: the explicitly requested model
 * source (multi-enterprise: the source the selected LLM model belongs to),
 * otherwise the legacy default enterprise session.
 */
async function resolveEnterpriseImageTarget(sourceId?: string): Promise<EnterpriseImageTarget | null> {
    if (sourceId && sourceId !== 'local' && sourceId !== 'sally') {
        const source = await resolveSource(sourceId);
        if (!source || source.kind !== 'enterprise' || !source.credential || !source.baseUrl) {
            return null;
        }
        return { baseUrl: source.baseUrl.replace(/\/+$/, ''), token: source.credential };
    }
    const session = await getEnterpriseSession();
    if (!session?.url || !session?.token) return null;
    return { baseUrl: session.url.replace(/\/+$/, ''), token: session.token };
}

/**
 * 本地无可用生图模型时回退到 enterprise 服务器的生图接口
 * （鉴权与模型解析都在服务端完成，模式同 wiki 的 callEnterpriseChatProxy）。
 * 返回 enterprise 的 { code, data, message } 信封，客户端按信封解包。
 */
async function generateImagesViaEnterprise(body: any): Promise<any> {
    const target = await resolveEnterpriseImageTarget(body?.sourceId);
    if (!target) {
        throw new Error('No enterprise session — sign in under Settings → Remote server');
    }
    const { sourceId: _sourceId, ...payload } = body;
    const response = await fetch(`${target.baseUrl}/api/images/generations`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${target.token}`,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(ENTERPRISE_IMAGE_TIMEOUT_MS),
    });
    if (!response.ok) {
        const text = await response.text().catch(() => '');
        if (response.status === 401) {
            throw new Error('Enterprise session expired — sign in again under Settings → Remote server');
        }
        throw new Error(`Enterprise image generation ${response.status}: ${text.slice(0, 500)}`);
    }
    return response.json();
}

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
    // 不再做版本区分；能力门控是本机已配置生图模型，否则回退 enterprise 服务器。
    const isEdit = Array.isArray(images) && images.length > 0;
    const promptForApi = isEdit ? buildImageEditPromptForApi(String(prompt)) : String(prompt);

    let cfg;
    try {
      cfg = await resolveImageModel(requestedModel, isEdit);
    } catch (err: any) {
      // 本地没有满足能力的生图模型：路由到所选模型源（多企业）或已连接
      // enterprise 服务器（legacy 默认源）的生图接口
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
        } else {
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