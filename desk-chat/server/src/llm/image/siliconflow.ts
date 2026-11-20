import { IGetImagesOptions } from '../../types/image';
import { DEEPBRICKS_API_KEY, DEEPBRICKS_BASE_URL } from '../../constants/llm';
import type { ResolvedImageModel } from '../../service/image-model';
import { compatPayloadStyle } from './providers';
import { logImageGen } from './debug-log';

function mapVolcengineImageSize(size?: string): string {
  if (!size) return '2K';
  const s = size.trim();
  if (/^1\.5k$/i.test(s)) return '1.5K';
  if (/^[124]k$/i.test(s)) return s.toUpperCase();
  if (/^\d+x\d+$/i.test(s)) return '2K';
  return s;
}

function resolveCompatGenerationsUrl(baseUrl: string): string {
  const base = baseUrl.replace(/\/$/, '');
  return `${base}/images/generations`;
}

function normalizeGenerationsResponse(json: any) {
  if (json?.data?.length) {
    return {
      created: json.created ?? Math.floor(Date.now() / 1000),
      data: json.data,
    };
  }
  const images = json?.images || json?.data?.images;
  if (Array.isArray(images) && images.length > 0) {
    const item = images[0];
    return {
      created: Math.floor(Date.now() / 1000),
      data: [{
        url: item.url,
        b64_json: item.b64_json || item.image,
        revised_prompt: item.revised_prompt,
      }],
    };
  }
  const output = json?.output;
  if (output?.results?.[0]) {
    const item = output.results[0];
    return {
      created: Math.floor(Date.now() / 1000),
      data: [{ url: item.url, b64_json: item.b64_json }],
    };
  }
  return { created: Math.floor(Date.now() / 1000), data: [] };
}

function buildCompatPayload(
  cfg: Pick<ResolvedImageModel, 'model' | 'provider' | 'baseUrl'>,
  body: IGetImagesOptions & { images?: { b64_json?: string; mime?: string }[] },
  operation: 'generate' | 'edit',
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    model: cfg.model || body.model,
    prompt: body.prompt,
  };

  if (operation === 'edit') {
    const first = body.images?.[0];
    const mime = first?.mime || 'image/png';
    const raw = first?.b64_json || '';
    if (!raw) throw new Error('Edit requires a reference image');
    const image = raw.startsWith('data:') ? raw : `data:${mime};base64,${raw}`;
    base.image = image;
  }

  switch (compatPayloadStyle(cfg)) {
    case 'siliconflow':
      return {
        ...base,
        batch_size: body.n || 1,
        num_inference_steps: 20,
        cfg: 4,
        ...(body.size && operation === 'generate' ? { image_size: body.size } : {}),
      };
    case 'volcengine':
      return {
        ...base,
        n: body.n || 1,
        size: mapVolcengineImageSize(body.size),
        output_format: 'png',
        watermark: false,
      };
    default:
      // OpenAI-compatible /images/generations (OpenRouter, Bailian workspace compat, etc.)
      {
        const openaiStyle: Record<string, unknown> = { ...base, n: body.n || 1 };
        if (body.size) openaiStyle.size = body.size;
        if (body.response_format) openaiStyle.response_format = body.response_format;
        return openaiStyle;
      }
  }
}

export async function postCompatImagesGenerations(
  cfg: Pick<ResolvedImageModel, 'model' | 'provider' | 'apiKey' | 'baseUrl'>,
  body: IGetImagesOptions & { images?: { b64_json?: string; mime?: string }[] },
  operation: 'generate' | 'edit',
) {
  const apiKey = cfg.apiKey || DEEPBRICKS_API_KEY;
  const baseUrl = (cfg.baseUrl || DEEPBRICKS_BASE_URL || '').replace(/\/$/, '');
  if (!apiKey || !baseUrl) {
    throw new Error('Image API requires apiKey and baseUrl in Admin → Image models');
  }

  const payload = buildCompatPayload(cfg, body, operation);
  const url = resolveCompatGenerationsUrl(baseUrl);

  const fetchInit: RequestInit = {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  };
  logImageGen('compat.generations.request', {
    url,
    operation,
    provider: cfg.provider,
    payloadStyle: compatPayloadStyle(cfg),
    model: payload.model,
    promptLength: body.prompt?.length,
    hasReferenceImage: operation === 'edit',
    payload: payload,
  });

  const response = await fetch(url, fetchInit);

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    logImageGen('compat.generations.error', {
      status: response.status,
      statusText: response.statusText,
      body: text.slice(0, 800),
    });
    throw new Error(`${response.status} ${response.statusText}${text ? `: ${text.slice(0, 300)}` : ''}`);
  }
  const json = await response.json();
  logImageGen('compat.generations.response', {
    keys: Object.keys(json || {}),
    dataLen: Array.isArray(json?.data) ? json.data.length : 0,
  });
  return normalizeGenerationsResponse(json);
}
