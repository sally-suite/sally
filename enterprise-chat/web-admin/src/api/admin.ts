import { request } from './client';
import type { UserRow, UserPage, ModelRow, ProviderRow, ProviderModelRow, Stats, ConfigValue, SkillRow, SkillPage, UsageStats, UsageLogPage } from '../types';

// ── Users ─────────────────────────────────────────────
export function fetchUsers(keyword = '', offset = 0, limit = 20) {
  return request<UserPage>('/api/admin/users', { method: 'POST', body: { keyword, offset, limit } });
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

// ── Usage ────────────────────────────────────────────
export function fetchUsage(days = 30) {
  return request<UsageStats>('/api/admin/usage', { method: 'POST', body: { days } });
}

export function fetchUsageLogs(offset = 0, limit = 50) {
  return request<UsageLogPage>('/api/admin/usage/logs', { method: 'POST', body: { offset, limit } });
}
