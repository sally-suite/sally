import type { ProviderRow } from '@/types';

/**
 * Well-known model providers. Used to surface providers that have not yet been
 * configured (no apiKey) so admins can set them up from the UI. Mirrors
 * packages/chat-list/constants/llm-model.ts.
 */
export const KNOWN_PROVIDERS: ProviderRow[] = [
  { id: 'openai', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', siteUrl: 'https://openai.com/' },
  { id: 'openrouter', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', siteUrl: 'https://openrouter.ai/' },
  { id: 'siliconflow', name: 'SiliconFlow', baseUrl: 'https://api.siliconflow.cn/v1', siteUrl: 'https://www.siliconflow.cn/' },
  { id: 'deepseek', name: 'DeepSeek', baseUrl: 'https://api.deepseek.com', siteUrl: 'https://platform.deepseek.com/' },
  { id: 'mistral', name: 'Mistral', baseUrl: 'https://api.mistral.ai/v1', siteUrl: 'https://mistral.ai/' },
  { id: 'zhipu', name: 'Zhipu AI (智谱)', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', siteUrl: 'https://open.bigmodel.cn/' },
  { id: 'zai', name: 'ZAI', baseUrl: 'https://api.z.ai/api/coding/paas/v4', siteUrl: 'https://z.ai/manage-apikey/apikey-list' },
  { id: 'minimax', name: 'MinMax', baseUrl: 'https://api.minimax.io/v1', siteUrl: 'https://platform.minimax.io/' },
  { id: 'moonshot', name: 'Moonshot AI (月之暗面)', baseUrl: 'https://api.moonshot.cn/v1', siteUrl: 'https://www.moonshot.cn/' },
  // LLM 对话默认；生图模型走 server 下发的 provider_catalog（业务空间 / 千问平台 maas 域名）
  { id: 'aliyun', name: 'Aliyun', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', siteUrl: 'https://bailian.console.aliyun.com/' },
  { id: 'ollama', name: 'Ollama', baseUrl: 'http://127.0.0.1:11434/v1', siteUrl: '' },
];
