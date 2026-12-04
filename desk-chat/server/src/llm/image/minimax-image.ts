import { IGetImagesOptions } from '../../types/image';
import { DEEPBRICKS_API_KEY } from '../../constants/llm';
import type { ResolvedImageModel } from '../../service/image-model';
import { logImageGen } from './debug-log';

function toImageUrl(img: { b64_json?: string; mime?: string }): string {
  const mime = img.mime || 'image/png';
  const raw = img.b64_json || '';
  if (!raw) return '';
  return raw.startsWith('data:') ? raw : `data:${mime};base64,${raw}`;
}

function minimaxResponseFormat(body: IGetImagesOptions): 'url' | 'b64_json' {
  return body.response_format === 'url' ? 'url' : 'b64_json';
}

function normalizeMinimaxResponse(json: any) {
  const items = Array.isArray(json?.data) ? json.data : [];
  const data: { url?: string; b64_json?: string; revised_prompt?: string }[] = [];
  for (const item of items) {
    if (item?.error) continue;
    if (item.b64_json) {
      data.push({ b64_json: item.b64_json, revised_prompt: item.revised_prompt });
    } else if (item.url) {
      data.push({ url: item.url, revised_prompt: item.revised_prompt });
    }
  }
  return {
    created: Math.floor(Date.now() / 1000),
    data,
  };
}

export async function postMinimaxH3Image(
  cfg: Pick<ResolvedImageModel, 'model' | 'provider' | 'apiKey' | 'baseUrl'>,
  body: IGetImagesOptions & { images?: { b64_json?: string; mime?: string }[] },
  operation: 'generate' | 'edit',
) {
  const apiKey = cfg.apiKey || DEEPBRICKS_API_KEY;
  const base = (cfg.baseUrl || '').replace(/\/$/, '');
  if (!apiKey || !base) {
    throw new Error('MiniMax image requires apiKey and baseUrl in Admin → Image models');
  }

  const model = cfg.model || body.model;
  const response_format = minimaxResponseFormat(body);
  const path = operation === 'edit' ? '/images/edits' : '/images/generations';
  const url = `${base}${path}`;

  let payload: Record<string, unknown>;

  if (operation === 'edit') {
    const refs = (body.images || []).map(toImageUrl).filter(Boolean).slice(0, 16);
    if (refs.length === 0) {
      throw new Error('MiniMax image edit requires 1–16 reference images in image_paths');
    }
    payload = {
      model,
      prompt: body.prompt,
      images: refs.map((image_url) => ({ image_url })),
      size: 'auto',
      n: body.n || 1,
      response_format,
    };
  } else {
    payload = {
      model,
      prompt: body.prompt,
      n: body.n || 1,
      response_format,
    };
    if (body.size && /^\d+x\d+$/i.test(body.size)) {
      payload.size = body.size;
    } else {
      payload.aspect_ratio = 'auto';
      payload.area = '2K';
    }
  }

  logImageGen('minimax.request', {
    url,
    operation,
    model,
    promptLength: body.prompt?.length,
    imageRefCount: body.images?.length ?? 0,
    payload,
  });

  const fetchInit: RequestInit = {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  };
  try {
    fetchInit.signal = AbortSignal.timeout(620_000);
  } catch {
    /* ignore */
  }

  const response = await fetch(url, fetchInit);
  const text = await response.text().catch(() => '');

  if (!response.ok) {
    logImageGen('minimax.error', {
      status: response.status,
      statusText: response.statusText,
      body: text.slice(0, 800),
    });
    throw new Error(`${response.status} ${response.statusText}${text ? `: ${text.slice(0, 300)}` : ''}`);
  }

  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Invalid JSON from MiniMax: ${text.slice(0, 200)}`);
  }

  const out = normalizeMinimaxResponse(json);
  logImageGen('minimax.response', {
    dataLen: out.data.length,
    output_format: json?.output_format,
  });
  if (!out.data.length) {
    throw new Error('MiniMax returned no successful images in data[]');
  }
  return out;
}