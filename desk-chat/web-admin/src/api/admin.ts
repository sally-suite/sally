import { request } from './client';
import type {
  UsageStats,
  UsageLogPage,
  ModelRow,
  ProviderRow,
  ProviderModelRow,
  MCPAdminServerPage,
  MCPAdminServer,
  MCPToolsResult,
  UserPromptPage,
  UserPromptRow,
  ToolPage,
  ToolRow,
  ErrorLogPage,
  ErrorLogFilter,
  ErrorLogOptions,
} from '../types';

// ── Usage ───────────────────────────────────────────────
export function fetchUsage(days = 30) {
  return request<UsageStats>('/api/admin/usage', { method: 'POST', body: { days } });
}

export function fetchUsageLogs(offset = 0, limit = 50) {
  return request<UsageLogPage>('/api/admin/usage/logs', { method: 'POST', body: { offset, limit } });
}

// ── Models ──────────────────────────────────────────────
export function fetchModels() {
  return request<ModelRow[]>('/api/admin/models/get_models', { method: 'POST', body: {} });
}

export function addModel(data: Partial<ModelRow> & { id?: number }) {
  return request<ModelRow>('/api/admin/models/add_model', { method: 'POST', body: data });
}

export function removeModel(data: { provider: string; model: string }) {
  return request<number>('/api/admin/models/remove_model', { method: 'POST', body: data });
}

// ── Image models ────────────────────────────────────────
export interface ImageModelsCatalog {
  /** Rows are DB records; ImageModels.tsx owns the concrete field shape. */
  list: any[];
  defaultGenerate?: Record<string, unknown> | null;
  defaultEdit?: Record<string, unknown> | null;
}

export interface ImageProviderCatalogEntry {
  id: string;
  name: string;
  defaultBaseUrl: string;
  siteUrl?: string;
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
  cloudQwenHosts: string[];
  legacyCompatFragments: string[];
  placeholderPattern: string;
}

export interface ImageProviderCatalog {
  providers: ImageProviderCatalogEntry[];
  presets: ImageModelCatalogPreset[];
  urlRules: ImageUrlRules;
}

/** Built-in provider/preset/url-rule catalog, single source of truth on the server. */
export function fetchImageProviderCatalog() {
  return request<ImageProviderCatalog>('/api/admin/image_models/provider_catalog', { method: 'POST', body: {} });
}

export function fetchImageModels() {
  return request<ImageModelsCatalog>('/api/admin/image_models/get_models', { method: 'POST', body: {} });
}

export function addImageModel(data: Record<string, unknown>) {
  return request<Record<string, unknown>>('/api/admin/image_models/add_model', { method: 'POST', body: data });
}

export function removeImageModel(data: { id?: number; provider?: string; model: string }) {
  return request<number>('/api/admin/image_models/remove_model', { method: 'POST', body: data });
}

export function setDefaultImageGenerate(id: number) {
  return request<unknown>('/api/admin/image_models/set_default_generate', { method: 'POST', body: { id } });
}

export function setDefaultImageEdit(id: number) {
  return request<unknown>('/api/admin/image_models/set_default_edit', { method: 'POST', body: { id } });
}

// Providers — 桌面版由 /api/models/* 提供
export function fetchProviders() {
  return request<ProviderRow[]>('/api/models/get_providers', { method: 'POST', body: {} });
}

export function addProvider(data: { id: string; name: string; baseUrl: string; apiKey: string }) {
  return request<ProviderRow>('/api/models/add_provider', { method: 'POST', body: data });
}

export function removeProvider(id: string) {
  return request<number>('/api/models/remove_provider', { method: 'POST', body: { id } });
}

export function fetchProviderModels(providerId: string) {
  return request<ProviderModelRow[]>('/api/models/get_provider_models', { method: 'POST', body: { providerId } });
}

// ── User Prompts（快捷提示词）──────────────────────────
export interface UserPromptListParams {
  keyword?: string;
  type?: string;
  agent?: string;
  email?: string;
  isOfficial?: boolean | '';
  offset?: number;
  limit?: number;
}

export function fetchUserPrompts(params: UserPromptListParams = {}) {
  return request<UserPromptPage>('/api/admin/user-prompts/list', {
    method: 'POST',
    body: { limit: 50, ...params },
  });
}

export interface UserPromptSavePayload {
  id?: number;
  type?: string | null;
  name: string;
  description?: string;
  agent?: string | null;
  prompt: string;
  order?: number;
  email?: string | null;
  isOfficial?: boolean;
}

export function saveUserPrompt(data: UserPromptSavePayload) {
  return request<UserPromptRow>('/api/admin/user-prompts/save', { method: 'POST', body: data });
}

export function removeUserPrompt(id: number) {
  return request<number>('/api/admin/user-prompts/remove', { method: 'POST', body: { id } });
}

// ── Tools（工具/插件管理）───────────────────────────────
export function fetchToolsCatalog(type?: string) {
  return request<{ list: ToolRow[] }>('/api/admin/tools/catalog', { method: 'POST', body: { type } });
}

export function fetchTools(params: { type?: string; keyword?: string; offset?: number; limit?: number } = {}) {
  return request<ToolPage>('/api/admin/tools/list', { method: 'POST', body: { limit: 200, ...params } });
}

export function toggleTool(id: number, enabled: boolean) {
  return request<unknown>('/api/admin/tools/toggle', { method: 'POST', body: { id, enabled } });
}

export function syncToolCatalog() {
  return request<{ total: number }>('/api/admin/tools/sync_catalog', { method: 'POST', body: {} });
}

// ── MCP ─────────────────────────────────────────────────
export function fetchMCPServers() {
  return request<MCPAdminServerPage>('/api/admin/mcp/servers');
}

export interface MCPAddPayload {
  name: string;
  type?: string;
  description?: string;
  tag?: string;
  url?: string;
  command?: string;
  args?: string[];
  authRequired?: boolean;
  authWebsite?: string;
  authHeaders?: Record<string, string>;
  autoStart?: boolean;
}

export function addMCPServer(data: MCPAddPayload) {
  return request<MCPAdminServer>('/api/admin/mcp/servers', { method: 'POST', body: data });
}

export function updateMCPServer(data: Partial<MCPAddPayload> & { id: string }) {
  return request<MCPAdminServer>('/api/admin/mcp/servers/update', { method: 'POST', body: data });
}

export function startMCPServer(serverId: string) {
  return request<{ ok: boolean }>('/api/admin/mcp/servers/start', { method: 'POST', body: { serverId } });
}

export function stopMCPServer(serverId: string) {
  return request<{ ok: boolean }>('/api/admin/mcp/servers/stop', { method: 'POST', body: { serverId } });
}

export function removeMCPServer(serverId: string) {
  return request<{ ok: boolean }>('/api/admin/mcp/servers/remove', { method: 'POST', body: { serverId } });
}

export function fetchMCPServerTools(serverId: string) {
  return request<MCPToolsResult>(`/api/admin/mcp/servers/${serverId}/tools`);
}

// ── Error Logs（错误日志）───────────────────────────────
export function fetchErrorLogs(filter: ErrorLogFilter = {}) {
  return request<ErrorLogPage>('/api/admin/error-logs/list', { method: 'POST', body: filter });
}

export function fetchErrorLogOptions() {
  return request<ErrorLogOptions>('/api/admin/error-logs/options', { method: 'POST', body: {} });
}

// ── Agent settings（~/.Sally/config.json 的 UI 编辑器）─────────────
export interface AgentSettings {
  /** agent.maxSteps as stored in config.json; null when unset. */
  maxSteps: number | null;
  /** Effective default after the resolution chain (file > env > built-in). */
  effectiveDefault: number;
  /** Where effectiveDefault comes from. */
  source: 'config' | 'env' | 'default';
  /** Absolute path of the local config file on this machine. */
  filePath: string;
  /** Extra writable sandbox roots (agent.extraWritableDirs). */
  extraWritableDirs: string[];
}

export function fetchAgentSettings() {
  return request<AgentSettings>('/api/admin/agent-settings');
}

/** List subdirectories of a local path (home when omitted) for the dir picker. */
export function browseDirs(path?: string) {
  const query = path ? `?path=${encodeURIComponent(path)}` : '';
  return request<{ current: string; parent: string | null; dirs: string[] }>(
    `/api/admin/agent-settings/browse${query}`,
  );
}

/** Partial update: only the fields present in the payload are written. */
export function saveAgentSettings(patch: { maxSteps?: number | null; extraWritableDirs?: string[] }) {
  return request<AgentSettings>('/api/admin/agent-settings', { method: 'POST', body: patch });
}

