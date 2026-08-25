export interface UserRow {
  id: string;
  name: string;
  email: string;
  isAdmin: boolean;
  enabled: boolean;
  registrationDate?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface UserPage {
  list: UserRow[];
  total: number;
}

export interface ModelRow {
  id: number;
  provider: string;
  model: string;
  name?: string;
  baseUrl?: string;
  apiKey?: string;
  email?: string;
}

export interface ProviderRow {
  id: string;
  name: string;
  baseUrl?: string;
  apiKey?: string;
  siteUrl?: string;
}

export interface ProviderModelRow {
  id: string;
  object?: string;
  created?: number;
  owned_by?: string;
}

export interface Stats {
  users: number;
  admins: number;
  sessions: number;
  messages: number;
  models: number;
  providers: number;
}

export interface ConfigValue {
  id?: number;
  name: string;
  value: string;
}

export interface SkillRow {
  id: number;
  name: string;
  type?: string;
  displayName?: string;
  description?: string;
  instruction?: string;
  email?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SkillPage {
  list: SkillRow[];
  total: number;
}

export interface UsageTotals {
  tokens: number;
  prompt_tokens: number;
  completion_tokens: number;
  calls: number;
  users: number;
  avg_latency: number;
}

export interface UsageTrendItem {
  day: string;
  tokens: number;
  calls: number;
}

export interface UsageGroupItem {
  model?: string;
  provider?: string;
  email?: string;
  tokens: number;
  calls: number;
}

export interface UsageStats {
  days: number;
  totals: UsageTotals;
  trend: UsageTrendItem[];
  byModel: UsageGroupItem[];
  byUser: UsageGroupItem[];
}

export interface UsageLogRow {
  id: number;
  email: string;
  provider: string;
  model: string;
  agent?: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs?: number;
  stream: boolean;
  status?: string;
  createdAt?: string;
}

export interface UsageLogPage {
  list: UsageLogRow[];
  total: number;
}
