/**
 * Image provider registry: one place that decides which upstream API a
 * configured image model talks to (OpenAI SDK, compat /images/generations,
 * DashScope multimodal, MiniMax H3). Each provider is a small declarative
 * entry (provider ids / baseUrl hosts + endpoint choice by model family);
 * model-name matching lives only in imageModelFamily().
 * @module llm/image/providers
 */

import {
  BAILIAN_LEGACY_DASHSCOPE_HOST,
  BAILIAN_MAAS_HOST,
  isCloudQwenImageApiHost,
  isLegacyDashscopeCompatBaseUrl,
  QIANWEN_MAAS_HOST,
} from '../../constants/bailian-image';

export type ImageEndpoint =
  | 'openai-sdk'
  | 'compat-generations'
  | 'dashscope-multimodal'
  | 'minimax-h3';

export type CompatPayloadStyle = 'openai' | 'siliconflow' | 'volcengine';

export type ImageModelFamily =
  | 'minimax-h3'
  | 'qwen-image'
  | 'qwen-mt-image'
  | 'wan'
  | 'seedream'
  | 'kolors'
  | 'other';

/** Model-name → family, the single matching point for all routing rules. */
export function imageModelFamily(model: string): ImageModelFamily {
  const m = (model || '').toLowerCase();
  if (m.includes('minimax-h3-image')) return 'minimax-h3';
  if (m.includes('qwen-mt-image')) return 'qwen-mt-image';
  if (m.includes('qwen-image')) return 'qwen-image'; // qwen-image / qwen-image-edit / qwen/qwen-image
  if (m.includes('wan2.7-image') || m.includes('wan2.6') || (m.startsWith('wan') && !m.includes('wanx'))) return 'wan';
  if (m.includes('doubao-seedream') || m.startsWith('seedream')) return 'seedream';
  if (m.includes('kolors')) return 'kolors';
  return 'other';
}

/** qwen/wan families served by Bailian (DashScope) endpoints. */
const ALIYUN_FAMILIES: ImageModelFamily[] = ['qwen-image', 'qwen-mt-image', 'wan'];
/** Families that edit/generate via compat POST /images/generations. */
const COMPAT_GENERATIONS_FAMILIES: ImageModelFamily[] = ['qwen-image', 'qwen-mt-image', 'seedream', 'kolors'];

interface ImageProviderSpec {
  id: string;
  /** cfg.provider (lower-cased) exact matches that select this spec. */
  providers?: string[];
  /** cfg.baseUrl (lower-cased) substrings that select this spec. */
  hosts?: string[];
  /** Skip this spec (keep scanning) unless the model family applies. */
  appliesTo?: (family: ImageModelFamily) => boolean;
  /** Endpoint once the spec is selected. Must be total for the spec. */
  endpoint: (family: ImageModelFamily, base: string) => ImageEndpoint;
}

/** Ordered: first provider/host hit decides; the fallback at the end is total. */
const PROVIDER_SPECS: ImageProviderSpec[] = [
  {
    id: 'minimax',
    providers: ['minimax'],
    hosts: ['minimax.cn', 'minimax.com', 'minimax.io'],
    appliesTo: (family) => family === 'minimax-h3',
    endpoint: () => 'minimax-h3',
  },
  {
    // Bailian / Qwen platform: DashScope native multimodal for qwen/wan models
    // (workspace /api/v1 or legacy dashscope compatible-mode base URLs); their
    // OpenAI-compat workspace URLs use /images/generations. Unrelated model
    // names under these providers stay on the OpenAI SDK path.
    id: 'bailian',
    providers: ['aliyun', 'qianwen'],
    hosts: [BAILIAN_MAAS_HOST, QIANWEN_MAAS_HOST, BAILIAN_LEGACY_DASHSCOPE_HOST],
    endpoint: (family, base) => {
      if (!ALIYUN_FAMILIES.includes(family)) return 'openai-sdk';
      if (/\/api\/v1\/?$/.test(base.replace(/\/$/, '')) && !base.includes('compatible-mode')) return 'dashscope-multimodal';
      if (isLegacyDashscopeCompatBaseUrl(base)) return 'dashscope-multimodal';
      if (isCloudQwenImageApiHost(base) && !base.includes('compatible-mode')) return 'dashscope-multimodal';
      return 'compat-generations';
    },
  },
  {
    id: 'siliconflow',
    providers: ['siliconflow'],
    hosts: ['siliconflow'],
    endpoint: () => 'compat-generations',
  },
  {
    id: 'openrouter',
    providers: ['openrouter'],
    hosts: ['openrouter'],
    endpoint: (family) => (COMPAT_GENERATIONS_FAMILIES.includes(family) ? 'compat-generations' : 'openai-sdk'),
  },
  {
    id: 'volcengine',
    providers: ['volcengine'],
    hosts: ['volces.com'],
    endpoint: (family) => (family === 'seedream' ? 'compat-generations' : 'openai-sdk'),
  },
];

export function resolveImageEndpoint(
  cfg: Pick<{ model: string; provider?: string; baseUrl?: string }, 'model' | 'provider' | 'baseUrl'>,
): { specId: string; endpoint: ImageEndpoint } {
  const family = imageModelFamily(cfg.model);
  const provider = (cfg.provider || '').toLowerCase();
  const base = (cfg.baseUrl || '').toLowerCase();

  for (const spec of PROVIDER_SPECS) {
    const selected =
      (spec.providers?.includes(provider) ?? false) ||
      (spec.hosts?.some((h) => base.includes(h)) ?? false);
    if (!selected) continue;
    if (spec.appliesTo && !spec.appliesTo(family)) continue;
    return { specId: spec.id, endpoint: spec.endpoint(family, base) };
  }
  return {
    specId: 'default',
    endpoint: COMPAT_GENERATIONS_FAMILIES.includes(family) ? 'compat-generations' : 'openai-sdk',
  };
}

/** Which body shape a compat /images/generations call needs for this model. */
export function compatPayloadStyle(
  cfg: Pick<{ provider?: string; baseUrl?: string }, 'provider' | 'baseUrl'>,
): CompatPayloadStyle {
  const provider = (cfg.provider || '').toLowerCase();
  const base = (cfg.baseUrl || '').toLowerCase();
  if (provider === 'siliconflow' || base.includes('siliconflow')) return 'siliconflow';
  if (provider === 'volcengine' || base.includes('volces.com')) return 'volcengine';
  return 'openai';
}
