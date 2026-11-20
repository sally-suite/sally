import { IGetImagesOptions } from '../../types/image';
import { DEEPBRICKS_API_KEY } from '../../constants/llm';
import {
  assertBailianImageBaseUrl,
  BAILIAN_API_V1_SUFFIX,
  BAILIAN_COMPAT_MODE_SUFFIX,
  BAILIAN_MULTIMODAL_GENERATION_PATH,
  isCloudQwenImageApiHost,
  isLegacyDashscopeCompatBaseUrl,
} from '../../constants/bailian-image';
import type { ResolvedImageModel } from '../../service/image-model';
import { logImageGen } from './debug-log';

/** Resolve user-configured base URL to DashScope multimodal API root (…/api/v1). */
export function resolveAliyunDashScopeApiRoot(baseUrl: string): string {
  let u = assertBailianImageBaseUrl(baseUrl).replace(/\/$/, '');
  u = u.replace(new RegExp(`${BAILIAN_MULTIMODAL_GENERATION_PATH.replace(/\//g, '\\/')}$`), '');
  if (u.endsWith(BAILIAN_API_V1_SUFFIX)) return u;
  if (u.endsWith(BAILIAN_COMPAT_MODE_SUFFIX)) {
    return u.replace(new RegExp(`${BAILIAN_COMPAT_MODE_SUFFIX.replace(/\//g, '\\/')}$`), BAILIAN_API_V1_SUFFIX);
  }
  const m = u.match(/^(https?:\/\/[^/]+)/);
  if (m && isCloudQwenImageApiHost(u)) return `${m[1]}${BAILIAN_API_V1_SUFFIX}`;
  if (!isCloudQwenImageApiHost(u)) {
    throw new Error(
      'Qwen image models need a baseUrl on maas.aliyuncs.com (Bailian workspace) or maas.qianwenaiapi.com (Qwen AI platform).',
    );
  }
  return `${u}${BAILIAN_API_V1_SUFFIX}`.replace(
    new RegExp(`${BAILIAN_API_V1_SUFFIX.replace(/\//g, '\\/')}${BAILIAN_API_V1_SUFFIX.replace(/\//g, '\\/')}$`),
    BAILIAN_API_V1_SUFFIX,
  );
}

/**
 * Qwen / 万相生图在百炼上走 DashScope multimodal-generation（或工作区 OpenAI compat）。
 * 默认 dashscope…/compatible-mode 没有 /images/generations → 用本 API。
 * 路由判定见 providers.ts 的 bailian spec；本文件只负责执行。
 */
function dashScopeSize(size?: string): string | undefined {
  if (!size) return undefined;
  return size.replace(/x/gi, '*');
}

function buildImageContent(
  images: { b64_json?: string; mime?: string }[] | undefined,
  prompt: string,
): Record<string, string>[] {
  const content: Record<string, string>[] = [];
  for (const img of images || []) {
    const mime = img.mime || 'image/png';
    const raw = img.b64_json || '';
    if (!raw) continue;
    const image = raw.startsWith('data:') ? raw : `data:${mime};base64,${raw}`;
    content.push({ image });
  }
  content.push({ text: prompt });
  return content;
}

function normalizeMultimodalResponse(json: any) {
  const urls: string[] = [];
  const choices = json?.output?.choices;
  if (Array.isArray(choices)) {
    for (const ch of choices) {
      const parts = ch?.message?.content;
      if (!Array.isArray(parts)) continue;
      for (const part of parts) {
        if (part?.image) urls.push(String(part.image));
      }
    }
  }
  if (urls.length === 0 && json?.output?.results?.[0]?.url) {
    urls.push(String(json.output.results[0].url));
  }
  return {
    created: Math.floor(Date.now() / 1000),
    data: urls.map((url) => ({ url })),
  };
}

export async function postAliyunMultimodalGeneration(
  cfg: Pick<ResolvedImageModel, 'model' | 'provider' | 'apiKey' | 'baseUrl'>,
  body: IGetImagesOptions & { images?: { b64_json?: string; mime?: string }[] },
  operation: 'generate' | 'edit',
) {
  const apiKey = cfg.apiKey || DEEPBRICKS_API_KEY;
  if (!apiKey) {
    throw new Error('Image API requires apiKey in Admin → Image models');
  }

  const prompt = body.prompt || '';
  if (!prompt) throw new Error('prompt is required');

  if (operation === 'edit' && !body.images?.some((i) => i.b64_json)) {
    throw new Error('Image edit requires reference image(s) in image_paths');
  }

  const apiRoot = resolveAliyunDashScopeApiRoot(cfg.baseUrl || '');
  const url = `${apiRoot}${BAILIAN_MULTIMODAL_GENERATION_PATH}`;

  const parameters: Record<string, unknown> = {
    n: body.n || 1,
    result_format: 'message',
    prompt_extend: true,
  };
  const dsSize = dashScopeSize(body.size);
  if (dsSize) parameters.size = dsSize;

  const payload = {
    model: cfg.model || body.model,
    input: {
      messages: [
        {
          role: 'user',
          content:
            operation === 'edit'
              ? buildImageContent(body.images, prompt)
              : [{ text: prompt }],
        },
      ],
    },
    parameters,
  };

  logImageGen('aliyun.multimodal.request', {
    url,
    operation,
    model: payload.model,
    promptLength: prompt.length,
    imageRefCount: body.images?.length ?? 0,
    parameters,
  });

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const text = await response.text().catch(() => '');
  if (!response.ok) {
    logImageGen('aliyun.multimodal.error', {
      status: response.status,
      statusText: response.statusText,
      body: text.slice(0, 800),
    });
    let hint = '';
    if (response.status === 404 && isLegacyDashscopeCompatBaseUrl(cfg.baseUrl || '')) {
      hint = ' Configure a workspace Base URL (…maas.aliyuncs.com…/api/v1) from the Bailian console.';
    }
    throw new Error(`${response.status} ${response.statusText}${text ? `: ${text.slice(0, 300)}` : ''}${hint}`);
  }

  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Invalid JSON from DashScope: ${text.slice(0, 200)}`);
  }

  if (json?.code) {
    logImageGen('aliyun.multimodal.error', { code: json.code, message: json.message });
    throw new Error(json.message || json.code);
  }

  const out = normalizeMultimodalResponse(json);
  logImageGen('aliyun.multimodal.response', {
    request_id: json?.request_id,
    dataLen: out.data.length,
  });
  if (!out.data.length) {
    throw new Error('DashScope returned no images in output.choices');
  }
  return out;
}