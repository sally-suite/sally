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

export type ReasoningEffort = 'off' | 'low' | 'medium' | 'high';

export interface ModelConfigRow {
  id?: number;
  provider: string;
  model: string;
  temperature?: number;
  max_tokens?: number;
  enable_thinking?: boolean;
  reasoning_effort?: ReasoningEffort;
  /** true = 管理端强制锁定，用户端传参将被忽略 */
  locked?: boolean;
  createdAt?: string;
  updatedAt?: string;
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

// ── Session Logs ───────────────────────────────────────
export interface SessionLogRow {
  id: string;
  email: string;
  agent?: string;
  model?: string;
  input?: string;
  pinned?: boolean;
  messageCount?: number;
  memoryCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface SessionLogPage {
  list: SessionLogRow[];
  total: number;
}

export interface SessionLogFilter {
  email?: string;
  model?: string;
  keyword?: string;
  offset?: number;
  limit?: number;
}

export interface SessionDetail {
  id: string;
  email: string;
  agent?: string;
  model?: string;
  input?: string;
  messages: any[];
  memory: any[];
  tree: any;
  tasks?: any[];
  projectId?: number;
  pinned?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface SessionTrendItem {
  day: string;
  sessions: number;
  messages: number;
}

export interface SessionStats {
  days: number;
  totalSessions: number;
  totalMessages: number;
  trend: SessionTrendItem[];
}

export interface SessionLogOptions {
  emails: string[];
  models: string[];
}

// ── Agents & Agent Store ───────────────────────────────
export type AgentListingStatus = '' | 'pending' | 'approved' | 'rejected' | 'deprecated';

export interface AgentRow {
  id: number;
  type?: string;
  action?: string;
  avatar?: string;
  name: string;
  description?: string;
  introduce?: string;
  instruction?: string;
  tools?: string[];
  agents?: string[];
  visibility?: 'private' | 'public';
  status?: 'active' | 'inactive';
  isBuiltin?: boolean;
  version?: string;
  owner?: string;
  createdAt?: string;
  updatedAt?: string;
  // joined store-listing info
  listingStatus?: AgentListingStatus;
  isOfficial?: boolean;
  storeId?: number | null;
  categories?: string[];
  storeVersion?: string | null;
  installCount?: number;
  reviewComment?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
}

export interface AgentPage {
  list: AgentRow[];
  total: number;
}

// ── Built-in agent overrides (内置智能体定制) ─────────────────────────
export interface BuiltinOverrideValue {
  id?: number;
  name?: string | null;
  avatar?: string | null;
  description?: string | null;
  introduce?: string | null;
  instruction?: string | null;
  tools?: string[];
}

export interface BuiltinAgentCatalogItem {
  action: string;
  type: string;
  name: string;
  description: string;
  tools: string[];
  /** 从客户端插件提取的默认指令（instruction.md 全文） */
  defaultInstruction?: string;
  /** 从客户端插件提取的默认欢迎语 */
  defaultIntroduce?: string;
  /** 从客户端插件提取的默认工具列表 */
  defaultTools?: string[];
  override: BuiltinOverrideValue | null;
}


export interface BuiltinAgentCatalog {
  type: string;
  list: BuiltinAgentCatalogItem[];
}


// ── MCP Management ──────────────────────────────────────
export type MCPServerType = 'builtin' | 'stdio' | 'streamable-http';
export type MCPServerStatus = 'stopped' | 'running' | 'error';
export type MCPServerSource = 'builtin' | 'user' | 'config';

export interface MCPTool {
  name: string;
  description: string;
  inputSchema?: Record<string, any>;
}

export interface MCPAdminServer {
  id: string;
  name: string;
  description?: string;
  tag: string;
  locale?: string | null;
  type: MCPServerType;
  status: MCPServerStatus;
  capabilities?: Record<string, any> | null;
  enabled?: boolean;
  authRequired?: boolean;
  authWebsite?: string;
  url?: string;
  command?: string;
  args?: string[];
  source?: MCPServerSource;
  config?: Record<string, any>;
  userConfig?: Record<string, any>;
}

export interface MCPAdminServerPage {
  list: MCPAdminServer[];
}

export interface MCPToolsResult {
  tools: MCPTool[];
}

// ── AI 智能排版模板（format presets）────────────────────
export interface FormatTextStyle {
  fontSize?: number;
  lineHeight?: number;
  fontFamily?: string;
  spacingBefore?: number;
  spacingAfter?: number;
  textIndent?: number;
  textIndentUnit?: 'char' | 'pt';
  color?: string;
  fontWeight?: string;
  textAlignment?: 'left' | 'center' | 'right';
}

export interface FormatPresetRow {
  id: number;
  presetId: string;
  name: string;
  description?: string;
  config: string;
  templateFile?: string | null;
  enabled: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface FormatPresetPage {
  list: FormatPresetRow[];
  total: number;
}

export interface FormatTemplateUploadResult {
  url: string;
  fileName: string;
  size: number;
  config: Record<string, any> | null;
  parsed: boolean;
}
