/** Bailian / 千问平台 / DashScope image API hosts & paths (vendor domains — not user workspace id). */

/** Legacy per-workspace host: `https://llm-{id}.{region}.maas.aliyuncs.com` */
export const BAILIAN_MAAS_HOST = 'maas.aliyuncs.com';

/** Qwen AI platform regional host: `https://{region}.maas.qianwenaiapi.com` */
export const QIANWEN_MAAS_HOST = 'maas.qianwenaiapi.com';

export const BAILIAN_LEGACY_DASHSCOPE_HOST = 'dashscope.aliyuncs.com';

export const BAILIAN_IMAGE_PROVIDER_IDS = ['aliyun', 'qianwen'] as const;

export const BAILIAN_MULTIMODAL_GENERATION_PATH = '/services/aigc/multimodal-generation/generation';

export const BAILIAN_API_V1_SUFFIX = '/api/v1';

export const BAILIAN_COMPAT_MODE_SUFFIX = '/compatible-mode/v1';

export function isBailianMaaSBaseUrl(baseUrl: string): boolean {
  return baseUrl.toLowerCase().includes(BAILIAN_MAAS_HOST);
}

export function isQianwenMaaSBaseUrl(baseUrl: string): boolean {
  return baseUrl.toLowerCase().includes(QIANWEN_MAAS_HOST);
}

export function isCloudQwenImageApiHost(baseUrl: string): boolean {
  const b = baseUrl.toLowerCase();
  return b.includes(BAILIAN_MAAS_HOST) || b.includes(QIANWEN_MAAS_HOST);
}

export function isBailianImageProvider(provider?: string): boolean {
  const p = (provider || '').toLowerCase();
  return (BAILIAN_IMAGE_PROVIDER_IDS as readonly string[]).includes(p);
}

export function isLegacyDashscopeCompatBaseUrl(baseUrl: string): boolean {
  const b = baseUrl.toLowerCase();
  return b.includes(BAILIAN_LEGACY_DASHSCOPE_HOST) && b.includes('compatible-mode');
}

export function assertBailianImageBaseUrl(baseUrl?: string): string {
  const u = (baseUrl || '').trim();
  if (!u) {
    throw new Error(
      'Bailian image models require baseUrl in Admin → Image models (workspace URL from the Bailian console).',
    );
  }
  return u;
}
