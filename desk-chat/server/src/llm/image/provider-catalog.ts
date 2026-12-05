/**
 * Built-in image provider + model catalog served to web-admin (single source
 * of truth for the Admin → Image models setup UI: provider list, model
 * presets, and baseUrl validation rules). Routing/endpoint logic for actual
 * generation lives in ./providers.ts; entries here must stay consistent with
 * that registry (provider ids, hosts, examples).
 * @module llm/image/provider-catalog
 */

export interface ImageProviderCatalogEntry {
  id: string;
  name: string;
  defaultBaseUrl: string;
  siteUrl?: string;
  /** User must supply workspace Base URL (no vendor-wide default). */
  requiresWorkspaceBaseUrl?: boolean;
}

export interface ImageModelCatalogPreset {
  id: string;
  providerId: string;
  model: string;
  label: string;
  description?: string;
  adapter: 'openai-generations' | 'openai-edits' | 'openai-unified';
  capabilities: ('generate' | 'edit')[];
  baseUrl?: string;
  popular?: boolean;
}

export interface ImageUrlRules {
  /** baseUrl substrings that mark the vendor image API hosts. */
  cloudQwenHosts: string[];
  /** when ALL fragments appear, the URL is the LLM-only compat root (invalid for images). */
  legacyCompatFragments: string[];
  /** regex matching unedited placeholder text inside a workspace URL. */
  placeholderPattern: string;
}

const BAILIAN_WORKSPACE_BASE_URL_EXAMPLE =
  'https://llm-<workspaceId>.cn-beijing.maas.aliyuncs.com/api/v1';
const QIANWEN_IMAGE_BASE_URL_EXAMPLE = 'https://cn-beijing.maas.qianwenaiapi.com/api/v1';

export const IMAGE_URL_RULES: ImageUrlRules = {
  cloudQwenHosts: ['maas.aliyuncs.com', 'maas.qianwenaiapi.com'],
  legacyCompatFragments: ['dashscope.aliyuncs.com', 'compatible-mode'],
  placeholderPattern: 'YOUR[-_]?WORKSPACE|<\\s*workspace[\\w.-]*\\s*>|<\\s*workspaceId\\s*>|\\bx{3,}\\b',
};

export const IMAGE_PROVIDERS: ImageProviderCatalogEntry[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    defaultBaseUrl: 'https://api.openai.com/v1',
    siteUrl: 'https://platform.openai.com/api-keys',
  },
  {
    id: 'siliconflow',
    name: 'SiliconFlow',
    defaultBaseUrl: 'https://api.siliconflow.cn/v1',
    siteUrl: 'https://cloud.siliconflow.cn/account/ak',
  },
  {
    id: 'aliyun',
    name: '阿里云百炼',
    defaultBaseUrl: BAILIAN_WORKSPACE_BASE_URL_EXAMPLE,
    requiresWorkspaceBaseUrl: true,
    siteUrl:
      'https://docs.bailian.console.aliyun.com/zh/model-studio/qwen-image-generation-and-editing-api-reference',
  },
  {
    id: 'qianwen',
    name: '千问 AI 平台',
    defaultBaseUrl: QIANWEN_IMAGE_BASE_URL_EXAMPLE,
    requiresWorkspaceBaseUrl: true,
    siteUrl: 'https://www.qianwenai.com/models/qwen-image-3.0#api-reference',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    siteUrl: 'https://openrouter.ai/keys',
  },
  {
    id: 'volcengine',
    name: '火山方舟',
    defaultBaseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    siteUrl: 'https://ark.volcengine.com/region:cn-beijing/docs/image-generation-api',
  },
  {
    id: 'minimax',
    name: 'MiniMax',
    defaultBaseUrl: 'https://api.minimax.cn/v1',
    siteUrl: 'https://platform.minimax.cn/docs/api-reference/image-generation-h3-generations',
  },
  {
    id: 'custom',
    name: '自定义',
    defaultBaseUrl: '',
    siteUrl: '',
  },
];

export const IMAGE_MODEL_PRESETS: ImageModelCatalogPreset[] = [
  // —— OpenAI ——
  {
    id: 'openai-gpt-image-2-6-sunburst',
    providerId: 'openai',
    model: 'gpt-image-2.6-sunburst',
    label: 'GPT Image 2.6 Sunburst',
    description: '高细节文生图 / 编辑',
    adapter: 'openai-unified',
    capabilities: ['generate', 'edit'],
    popular: true,
  },
  {
    id: 'openai-gpt-image-2-6-flare',
    providerId: 'openai',
    model: 'gpt-image-2.6-flare',
    label: 'GPT Image 2.6 Flare',
    description: '低延迟文生图 / 编辑',
    adapter: 'openai-unified',
    capabilities: ['generate', 'edit'],
    popular: true,
  },
  {
    id: 'openai-gpt-5-4-image-2',
    providerId: 'openai',
    model: 'gpt-5.4-image-2',
    label: 'GPT 5.4 Image 2',
    description: '最新一代 GPT 生图',
    adapter: 'openai-unified',
    capabilities: ['generate', 'edit'],
    popular: true,
  },
  // —— SiliconFlow ——
  {
    id: 'sf-qwen-image',
    providerId: 'siliconflow',
    model: 'Qwen/Qwen-Image',
    label: 'Qwen Image',
    description: '通义千问文生图',
    adapter: 'openai-generations',
    capabilities: ['generate'],
    popular: true,
  },
  {
    id: 'sf-qwen-image-edit-2509',
    providerId: 'siliconflow',
    model: 'Qwen/Qwen-Image-Edit-2509',
    label: 'Qwen Image Edit 2509',
    description: '通义千问图编辑',
    adapter: 'openai-edits',
    capabilities: ['edit'],
    popular: true,
  },
  {
    id: 'sf-z-image-turbo',
    providerId: 'siliconflow',
    model: 'Tongyi-MAI/Z-Image-Turbo',
    label: 'Z-Image Turbo',
    description: '通义 Z 文生图（加速）',
    adapter: 'openai-generations',
    capabilities: ['generate'],
    popular: true,
  },
  // —— 阿里云百炼 ——
  {
    id: 'aliyun-qwen-image-3-pro',
    providerId: 'aliyun',
    model: 'qwen-image-3.0-pro',
    label: 'Qwen Image 3.0 Pro',
    description: 'T2I + I2I，百炼最新 Pro',
    adapter: 'openai-generations',
    capabilities: ['generate', 'edit'],
    popular: true,
  },
  {
    id: 'aliyun-qwen-image-3',
    providerId: 'aliyun',
    model: 'qwen-image-3.0',
    label: 'Qwen Image 3.0',
    description: 'T2I + I2I，平衡质量与速度',
    adapter: 'openai-generations',
    capabilities: ['generate', 'edit'],
    popular: true,
  },
  {
    id: 'aliyun-qwen-image-2-1-pro',
    providerId: 'aliyun',
    model: 'qwen-image-2.1-pro',
    label: 'Qwen Image 2.1 Pro',
    description: 'T2I + 图编（最多 10 张参考图）',
    adapter: 'openai-generations',
    capabilities: ['generate', 'edit'],
    popular: true,
  },
  // —— OpenRouter ——
  {
    id: 'or-qwen-image-3-pro',
    providerId: 'openrouter',
    model: 'qwen/qwen-image-3-pro',
    label: 'Qwen Image 3 Pro',
    description: '图编走 /images/generations + image（非 /images/edits）',
    adapter: 'openai-generations',
    capabilities: ['generate', 'edit'],
    popular: true,
  },
  {
    id: 'or-gpt-image-2-6-sunburst',
    providerId: 'openrouter',
    model: 'openai/gpt-image-2.6-sunburst',
    label: 'GPT Image 2.6 Sunburst',
    adapter: 'openai-generations',
    capabilities: ['generate', 'edit'],
    popular: true,
  },
  {
    id: 'or-flux-3-image',
    providerId: 'openrouter',
    model: 'black-forest-labs/flux-3-image',
    label: 'FLUX 3 Image',
    adapter: 'openai-generations',
    capabilities: ['generate'],
    popular: true,
  },
  // —— 火山方舟 Seedream ——
  {
    id: 'volc-seedream-5-5',
    providerId: 'volcengine',
    model: 'doubao-seedream-5-5-261028',
    label: 'Seedream 5.5',
    description: '豆包文生图 / 图生图 / 交互编辑',
    adapter: 'openai-generations',
    capabilities: ['generate', 'edit'],
    popular: true,
  },
  {
    id: 'volc-seedream-5-pro',
    providerId: 'volcengine',
    model: 'doubao-seedream-5-0-pro-260628',
    label: 'Seedream 5.0 Pro',
    description: '文生图 + 图生图 + 图层拆分',
    adapter: 'openai-generations',
    capabilities: ['generate', 'edit'],
    popular: true,
  },
  // —— MiniMax H3 Image ——
  {
    id: 'mm-h3-image',
    providerId: 'minimax',
    model: 'MiniMax-H3-Image',
    label: 'H3 Image',
    description: '文生图 /v1/images/generations；图编 /v1/images/edits',
    adapter: 'openai-unified',
    capabilities: ['generate', 'edit'],
    popular: true,
  },
  {
    id: 'mm-h3-image-fast',
    providerId: 'minimax',
    model: 'MiniMax-H3-Image-Highspeed',
    label: 'H3 Image 高速',
    description: '文生图 /v1/images/generations；图编 /v1/images/edits',
    adapter: 'openai-unified',
    capabilities: ['generate', 'edit'],
    popular: true,
  },
];

export function buildImageProviderCatalog() {
  return {
    providers: IMAGE_PROVIDERS,
    presets: IMAGE_MODEL_PRESETS,
    urlRules: IMAGE_URL_RULES,
  };
}
