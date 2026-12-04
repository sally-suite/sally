import { request, getToken } from './client';
import type {
  FormatPresetPage,
  FormatPresetRow,
  FormatTemplateUploadResult,
  UserRow,
  UserPage,
  ModelRow,
  ProviderRow,
  ProviderModelRow,
  Stats,
  ConfigValue,
  SkillRow,
  SkillPage,
  SkillListingRow,
  SkillListingPage,
  UsageStats,
  UsageLogPage,
  ModelConfigRow,
  SessionLogPage,
  SessionLogFilter,
  SessionDetail,
  SessionLlmCallRow,
  SessionStats,
  SessionLogOptions,
  AgentRow,
  AgentPage,
  AgentListingStatus,
  BuiltinAgentCatalog,
  BuiltinAgentCatalogItem,
  BuiltinOverrideValue,
  MCPAdminServer,
  MCPAdminServerPage,
  MCPToolsResult,
  UserPromptPage,
  UserPromptRow,
  ToolPage,
  ToolRow,
  AuditLogPage,
  AuditLogOptions,
  AuditLogFilter,
  ErrorLogPage,
  ErrorLogOptions,
  ErrorLogFilter,
} from '../types';

// ── Audit Logs（操作审计日志）──────────────────────────
export function fetchAuditLogs(filter: AuditLogFilter = {}) {
  return request<AuditLogPage>('/api/admin/audit-logs/list', { method: 'POST', body: filter });
}

export function fetchAuditLogOptions() {
  return request<AuditLogOptions>('/api/admin/audit-logs/options', { method: 'POST', body: {} });
}

// ── Error Logs（服务端异常日志）────────────────────────
export function fetchErrorLogs(filter: ErrorLogFilter = {}) {
  return request<ErrorLogPage>('/api/admin/error-logs/list', { method: 'POST', body: filter });
}

export function fetchErrorLogOptions() {
  return request<ErrorLogOptions>('/api/admin/error-logs/options', { method: 'POST', body: {} });
}

// ── Users ─────────────────────────────────────────────
export function fetchUsers(keyword = '', offset = 0, limit = 20, role?: 'admin' | 'user') {
  return request<UserPage>('/api/admin/users', { method: 'POST', body: { keyword, offset, limit, role } });
}

export function createUser(data: {
  email: string;
  password: string;
  name?: string;
  isAdmin?: boolean;
  enabled?: boolean;
}) {
  return request<{ id: string; email: string }>('/api/admin/users/create', { method: 'POST', body: data });
}

export function updateUser(data: {
  id: string;
  name?: string;
  isAdmin?: boolean;
  enabled?: boolean;
  password?: string;
}) {
  return request<{ id: string; email: string }>('/api/admin/users/update', { method: 'POST', body: data });
}

export function removeUser(id: string) {
  return request<number>('/api/admin/users/remove', { method: 'POST', body: { id } });
}

// ── Stats ─────────────────────────────────────────────
export function fetchStats() {
  return request<Stats>('/api/admin/stats');
}

// ── Models ────────────────────────────────────────────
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

// ── Model Configs (global defaults) ─────────────────────
export function fetchModelConfigs() {
  return request<ModelConfigRow[]>('/api/admin/models/configs/get_configs', { method: 'POST', body: {} });
}

export function saveModelConfig(data: Partial<ModelConfigRow> & { provider: string; model: string }) {
  return request<ModelConfigRow>('/api/admin/models/configs/save_config', { method: 'POST', body: data });
}

export function removeModelConfig(data: { provider: string; model: string }) {
  return request<number>('/api/admin/models/configs/remove_config', { method: 'POST', body: data });
}

// ── Providers ───────────────────────────────────────────
// Provider endpoints are served by the /models routes on the backend
// (sally-enterprise/src/routes/models.ts).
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

// ── Config ────────────────────────────────────────────
export function getConfig(name: string) {
  return request<ConfigValue | null>('/api/admin/config?name=' + name);
}

export function saveConfig(name: string, value: string) {
  return request<ConfigValue>('/api/admin/config', { method: 'POST', body: { name, value } });
}

// ── OnlyOffice 集成配置 ───────────────────────────────
export interface OnlyOfficeStoredConfig {
  edition: string;
  publicUrl: string;
  internalUrl: string;
  dsInternalUrl: string;
  jwtEnabled: string;
  jwtSecret: string;
  collaboration?: string;
}

export interface OnlyOfficeEffectiveConfig {
  edition: 'developer' | 'enterprise';
  publicUrl: string;
  internalUrl: string;
  dsInternalUrl: string;
  jwtEnabled: boolean;
  collaboration: boolean;
  jwtSecretSet: boolean;
}

export interface OnlyOfficeTestResult {
  publicUrl: { ok: boolean; detail: string };
  dsInternalUrl?: { ok: boolean; detail: string };
}

// request() unwraps the { code, data, message } envelope, so these return the
// `data` payload directly.
export function getOnlyOfficeConfig() {
  return request<{
    stored: OnlyOfficeStoredConfig;
    effective: OnlyOfficeEffectiveConfig;
  }>('/api/admin/onlyoffice/config');
}

export function saveOnlyOfficeConfig(patch: Partial<OnlyOfficeStoredConfig> & { clearJwtSecret?: boolean }) {
  return request<{ edition: string; jwtSecretSet: boolean }>(
    '/api/admin/onlyoffice/config',
    { method: 'PUT', body: patch }
  );
}

export function testOnlyOfficeConnection(target?: string) {
  return request<OnlyOfficeTestResult & { ok: boolean }>(
    '/api/admin/onlyoffice/test',
    { method: 'POST', body: { target: target || '' } }
  );
}

// ── Email (SMTP) Config ───────────────────────────────
export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
  from: string;
}

export interface EmailConfig {
  enabled: boolean;
  subjectPrefix: string;
  smtp: SmtpConfig;
  hasPassword: boolean;
}

export function getEmailConfig() {
  return request<EmailConfig>('/api/admin/email-config');
}

export function saveEmailConfig(enabled: boolean, smtp: SmtpConfig, subjectPrefix = '') {
  return request<{ ok: boolean }>('/api/admin/email-config', {
    method: 'POST',
    body: { enabled, smtp, subjectPrefix },
  });
}

export function testEmailConfig(to: string) {
  return request<{ messageId: string }>('/api/admin/email-config/test', {
    method: 'POST',
    body: { to },
  });
}

// ── Skills ────────────────────────────────────────────
export function fetchSkills(keyword = '', offset = 0, limit = 100) {
  return request<SkillPage>('/api/admin/skills/get_skills', { method: 'POST', body: { keyword, offset, limit } });
}

export function addSkill(data: { id?: number; name: string; type?: string; displayName?: string; description?: string; instruction?: string }) {
  return request<SkillRow>('/api/admin/skills/add_skill', { method: 'POST', body: data });
}

export function removeSkill(id: number) {
  return request<number>('/api/admin/skills/remove_skill', { method: 'POST', body: { id } });
}

// ── Skill Hub（Skill 商店上架与审核）────────────────────
export function fetchSkillListings(params: { status?: string; keyword?: string; offset?: number; limit?: number } = {}) {
  return request<SkillListingPage>('/api/admin/skills/store/get_skills', {
    method: 'POST',
    body: { limit: 100, ...params },
  });
}

export function publishSkillToStore(id: number, directShow = false) {
  return request<any>('/api/admin/skills/store/publish', { method: 'POST', body: { id, directShow } });
}

export function setSkillDirectShow(id: number, directShow: boolean) {
  return request<any>('/api/admin/skills/store/set_direct_show', { method: 'POST', body: { id, directShow } });
}

export function approveSkillListing(id: number, reviewComment?: string) {
  return request<any>('/api/admin/skills/store/approve', { method: 'POST', body: { id, reviewComment } });
}

export function rejectSkillListing(id: number, reviewComment?: string) {
  return request<any>('/api/admin/skills/store/reject', { method: 'POST', body: { id, reviewComment } });
}

export function unpublishSkillListing(id: number) {
  return request<any>('/api/admin/skills/store/unpublish', { method: 'POST', body: { id } });
}

// ── Tool management ───────────────────────────────────
export function fetchToolsCatalog(type = '') {
  return request<{ type?: string; list?: ToolRow[]; types?: string[]; grouped?: Record<string, ToolRow[]> }>(
    '/api/admin/tools/catalog',
    { method: 'POST', body: { type } }
  );
}

export function fetchTools(params: { type?: string; keyword?: string; enabled?: boolean | ''; offset?: number; limit?: number }) {
  return request<ToolPage>('/api/admin/tools/list', {
    method: 'POST',
    body: {
      type: params.type || '',
      keyword: params.keyword || '',
      enabled: params.enabled === '' ? undefined : params.enabled,
      offset: params.offset ?? 0,
      limit: params.limit ?? 200,
    },
  });
}

export function saveTool(data: { id: number; displayName?: string; description?: string; enabled?: boolean; sortOrder?: number }) {
  return request<ToolRow>('/api/admin/tools/save', { method: 'POST', body: data });
}

export function toggleTool(id: number, enabled: boolean) {
  return request<ToolRow>('/api/admin/tools/toggle', { method: 'POST', body: { id, enabled } });
}

export function syncToolCatalog() {
  return request<{ total: number }>('/api/admin/tools/sync_catalog', { method: 'POST', body: {} });
}

// ── Usage ────────────────────────────────────────────
export function fetchUsage(days = 30, email?: string) {
  return request<UsageStats>('/api/admin/usage', {
    method: 'POST',
    body: { days, ...(email ? { email } : {}) },
  });
}

export function fetchUsageLogs(offset = 0, limit = 50, email?: string) {
  return request<UsageLogPage>('/api/admin/usage/logs', {
    method: 'POST',
    body: { offset, limit, ...(email ? { email } : {}) },
  });
}

export function fetchUsageUsers() {
  return request<{ list: string[] }>('/api/admin/usage/users', { method: 'POST', body: {} });
}

// ── Session Logs ─────────────────────────────────────
export function fetchSessionLogs(filter: SessionLogFilter = {}) {
  return request<SessionLogPage>('/api/admin/sessions/list', {
    method: 'POST',
    body: {
      email: filter.email || '',
      model: filter.model || '',
      source: filter.source || '',
      keyword: filter.keyword || '',
      offset: filter.offset || 0,
      limit: filter.limit ?? 20,
    },
  });
}

export function fetchSessionDetail(id: string) {
  return request<SessionDetail>('/api/admin/sessions/detail', { method: 'POST', body: { id } });
}

export function fetchSessionLlmCalls(id: string) {
  return request<SessionLlmCallRow[]>('/api/admin/sessions/llm-calls', { method: 'POST', body: { id } });
}

export function fetchSessionStats(days = 30, filter: { email?: string; model?: string } = {}) {
  return request<SessionStats>('/api/admin/sessions/stats', {
    method: 'POST',
    body: { days, email: filter.email || '', model: filter.model || '' },
  });
}

export function fetchSessionOptions() {
  return request<SessionLogOptions>('/api/admin/sessions/options', { method: 'POST', body: {} });
}

// ── Agents ────────────────────────────────────────────
export interface AgentFormPayload {
  id?: number;
  avatar?: string;
  type?: string;
  name: string;
  description: string;
  introduce?: string;
  instruction: string;
  tools?: string[];
  visibility?: 'private' | 'public';
  status?: 'active' | 'inactive';
  version?: string;
  categories?: string[];
  publishToStore?: boolean;
}

export function fetchAgents(
  keyword = '',
  status: AgentListingStatus | 'unlisted' = '',
  source = '',
  offset = 0,
  limit = 100
) {
  return request<AgentPage>('/api/admin/agents/get_agents', {
    method: 'POST',
    body: { keyword, status, source, offset, limit },
  });
}

export function addAgent(data: AgentFormPayload) {
  return request<AgentRow>('/api/admin/agents/add_agent', { method: 'POST', body: data });
}

export function updateAgent(data: AgentFormPayload & { id: number }) {
  return request<AgentRow>('/api/admin/agents/update_agent', { method: 'POST', body: data });
}

export function removeAgent(id: number) {
  return request<number>('/api/admin/agents/remove_agent', { method: 'POST', body: { id } });
}

export function approveAgent(id: number, reviewComment = '') {
  return request<AgentRow>('/api/admin/agents/approve_agent', { method: 'POST', body: { id, reviewComment } });
}

export function rejectAgent(id: number, reviewComment = '') {
  return request<AgentRow>('/api/admin/agents/reject_agent', { method: 'POST', body: { id, reviewComment } });
}

export function unpublishAgent(id: number) {
  return request<AgentRow>('/api/admin/agents/unpublish_agent', { method: 'POST', body: { id } });
}

// ── Built-in agent overrides (内置智能体定制) ──────────────────────────
export function fetchBuiltinCatalog(type = 'doc') {
  return request<BuiltinAgentCatalog>('/api/admin/agents/builtin_catalog', { method: 'POST', body: { type } });
}

export interface SaveBuiltinPayload {
  id?: number;
  type: string;
  action: string;
  name?: string;
  avatar?: string;
  description?: string;
  introduce?: string;
  instruction?: string;
  tools?: string[];
}

export function saveBuiltinAgent(data: SaveBuiltinPayload) {
  return request<AgentRow>('/api/admin/agents/save_builtin', { method: 'POST', body: data });
}

export function removeBuiltinAgent(id: number) {
  return request<number>('/api/admin/agents/remove_builtin', { method: 'POST', body: { id } });
}

// ── MCP Management ──────────────────────────────────────
export function fetchMCPServers() {
  return request<MCPAdminServerPage>('/api/admin/mcp/servers');
}

export interface MCPAddPayload {
  type: 'streamable-http' | 'stdio';
  name: string;
  tag?: string;
  description?: string;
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

// ── Format Presets（AI 智能排版模板）────────────────────
export function fetchFormatPresets(keyword = '', offset = 0, limit = 100) {
  return request<FormatPresetPage>('/api/admin/format-presets/list', { method: 'POST', body: { keyword, offset, limit } });
}

export interface FormatPresetSavePayload {
  presetId: string;
  name: string;
  description?: string;
  config?: any;
  templateFile?: string | null;
  enabled?: boolean;
  sortOrder?: number;
}

export function saveFormatPreset(data: FormatPresetSavePayload) {
  return request<FormatPresetRow>('/api/admin/format-presets/save', { method: 'POST', body: data });
}

export function removeFormatPreset(id: number) {
  return request<number>('/api/admin/format-presets/remove', { method: 'POST', body: { id } });
}

// ── 用户快捷提示词（user prompts）────────────────────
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
  email?: string | null;
  order?: number;
  isOfficial?: boolean;
}

export function saveUserPrompt(data: UserPromptSavePayload) {
  return request<UserPromptRow>('/api/admin/user-prompts/save', { method: 'POST', body: data });
}

export function removeUserPrompt(id: number) {
  return request<number>('/api/admin/user-prompts/remove', { method: 'POST', body: { id } });
}

export async function uploadFormatTemplate(file: File): Promise<FormatTemplateUploadResult> {
  const formData = new FormData();
  formData.append('file', file);
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = 'Bearer ' + token;
  const res = await fetch('/api/admin/format-presets/upload-template', { method: 'POST', headers, body: formData });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    throw new Error('Bad response');
  }
  if (!res.ok || (json && json.code !== 0)) {
    throw new Error(json?.message || 'Upload failed');
  }
  return json.data as FormatTemplateUploadResult;
}
