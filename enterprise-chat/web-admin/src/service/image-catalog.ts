/**
 * Image provider catalog for web-admin, fetched once from the local server
 * (Admin 生图模型配置页的数据源)。Provider 列表、模型预设与 baseUrl 校验规则
 * 全部由 server 下发（见 server/src/llm/image/provider-catalog.ts），
 * 这里只保留展示层转换（qianwen 预设复用、表单默认值填充）。
 */

import {
  fetchImageProviderCatalog,
  type ImageModelCatalogPreset,
  type ImageProviderCatalog,
  type ImageProviderCatalogEntry,
  type ImageUrlRules,
} from '@/api/admin';

export type ImageAdapterId = ImageModelCatalogPreset['adapter'];
export type ImageProviderPreset = ImageProviderCatalogEntry;
export type ImageModelPreset = ImageModelCatalogPreset;

let providers: ImageProviderPreset[] = [];
let presets: ImageModelPreset[] = [];
let urlRules: ImageUrlRules = { cloudQwenHosts: [], legacyCompatFragments: [], placeholderPattern: '' };
let loadPromise: Promise<void> | null = null;

export function loadImageProviderCatalog(force = false): Promise<void> {
  if (loadPromise && !force) return loadPromise;
  loadPromise = (async () => {
    const data: ImageProviderCatalog = await fetchImageProviderCatalog();
    providers = data?.providers || [];
    presets = data?.presets || [];
    urlRules = { ...urlRules, ...(data?.urlRules || {}) };
  })().catch((e) => {
    loadPromise = null;
    throw e;
  });
  return loadPromise;
}

export function getImageProviders(): ImageProviderPreset[] {
  return providers;
}

export function getImagePresets(): ImageModelPreset[] {
  return presets;
}

export function getImageProvider(id: string): ImageProviderPreset | undefined {
  return providers.find((p) => p.id === id);
}

function isQwenCloudImagePreset(p: ImageModelPreset): boolean {
  const m = p.model.toLowerCase();
  return (
    m.includes('qwen-image')
    || m.includes('qwen-mt-image')
    || m.includes('wan2.6')
    || m.includes('wan2.7-image')
  );
}

export function presetsForProvider(providerId: string): ImageModelPreset[] {
  if (providerId === 'custom') return [];
  if (providerId === 'qianwen') {
    return presets.filter((p) => p.providerId === 'aliyun' && isQwenCloudImagePreset(p)).map(
      (p) => ({ ...p, providerId: 'qianwen', id: `qianwen-${p.id.replace(/^aliyun-/, '')}` }),
    );
  }
  return presets.filter((p) => p.providerId === providerId);
}

export function resolveProviderId(provider?: string): string {
  if (!provider) return 'openai';
  const byId = providers.find((p) => p.id === provider);
  if (byId) return byId.id;
  const byName = providers.find((p) => p.name === provider);
  if (byName) return byName.id;
  return 'custom';
}

export function matchPresetId(providerId: string, model: string): string {
  const hit = presets.find((p) => p.providerId === providerId && p.model === model);
  return hit?.id ?? 'custom';
}

export function applyImagePreset(preset: ImageModelPreset) {
  const provider = getImageProvider(preset.providerId);
  return {
    providerId: preset.providerId,
    provider: preset.providerId === 'custom' ? '' : preset.providerId,
    model: preset.model,
    adapter: preset.adapter,
    baseUrl: preset.baseUrl || provider?.defaultBaseUrl || '',
    capabilityGenerate: preset.capabilities.includes('generate'),
    capabilityEdit: preset.capabilities.includes('edit'),
  };
}

// ── baseUrl 校验规则（数据驱动，规则内容由 server urlRules 下发） ──────────

export function isLegacyDashscopeCompatImageBaseUrl(baseUrl: string): boolean {
  const b = (baseUrl || '').trim().toLowerCase();
  const frags = urlRules.legacyCompatFragments;
  return frags.length > 0 && frags.every((f) => b.includes(f.toLowerCase()));
}

export function isCloudQwenImageApiHost(baseUrl: string): boolean {
  const b = (baseUrl || '').toLowerCase();
  return urlRules.cloudQwenHosts.some((h) => b.includes(h));
}

/** Workspace 型 provider：baseUrl 已填写且不是占位符/LLM 全局 compat 地址。 */
export function isBailianImageBaseUrlConfigured(baseUrl: string): boolean {
  const u = (baseUrl || '').trim();
  if (!u) return false;
  if (urlRules.placeholderPattern && new RegExp(urlRules.placeholderPattern, 'i').test(u)) return false;
  if (isLegacyDashscopeCompatImageBaseUrl(u)) return false;
  return isCloudQwenImageApiHost(u);
}

/** 误填 LLM 默认 / 空白 的工作空间地址，回退到该 provider 的示例 baseUrl。 */
export function normalizeCloudImageBaseUrl(providerId: string, baseUrl?: string): string {
  const u = (baseUrl || '').trim();
  const provider = getImageProvider(providerId);
  if (!provider?.requiresWorkspaceBaseUrl) return u;
  if (!u || isLegacyDashscopeCompatImageBaseUrl(u)) return provider.defaultBaseUrl || '';
  return u;
}
