import AuditLog from '../models/audit_logs';

/**
 * 管理员操作审计日志服务。
 *
 * 审计写入必须是"尽力而为"：任何写库失败都不允许影响业务请求，
 * 因此所有入口都吞掉异常（仅打 console.error）。
 */

/** 需要从请求体中脱敏的字段名（小写匹配）。 */
const SENSITIVE_KEYS = new Set([
  'password', 'passwordhash', 'newpassword', 'oldpassword',
  'apikey', 'api_key', 'token', 'authorization', 'secret',
  'authheaders', 'auth_headers', 'authwebsite', 'key',
]);

/** 单个字段值的最大存储长度，超长截断。 */
const MAX_VALUE_LENGTH = 2000;

/** 递归脱敏：敏感字段替换为 ***，超长字符串截断。 */
export function sanitizeBody(value: any, depth = 0): any {
  if (value == null) return value;
  if (depth > 6) return '[deep]';
  if (typeof value === 'string') {
    return value.length > MAX_VALUE_LENGTH ? value.slice(0, MAX_VALUE_LENGTH) + '…[truncated]' : value;
  }
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((v) => sanitizeBody(v, depth + 1));
  }
  const out: any = {};
  for (const [k, v] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(k.toLowerCase())) {
      out[k] = '***';
    } else {
      out[k] = sanitizeBody(v, depth + 1);
    }
  }
  return out;
}

/** path 前缀 → 审计模块。 */
function resolveModule(path: string): string {
  // /api/admin/users/create -> users
  const rest = path.replace(/^\/api\/admin\//, '');
  return rest.split('/')[0] || 'admin';
}

// ── 动作中文描述映射 ─────────────────────────────────────────
// key 为去掉前缀后的 path（如 users/create）；未匹配时按语义后缀兜底。
const ACTION_LABELS: Record<string, string> = {
  // users
  'users/create': '创建用户',
  'users/update': '更新用户',
  'users/remove': '删除用户',
  // models
  'models/add_model': '保存模型',
  'models/remove_model': '删除模型',
  'models/configs/save_config': '保存模型配置',
  'models/configs/remove_config': '删除模型配置',
  // skills
  'skills/add_skill': '保存技能',
  'skills/remove_skill': '删除技能',
  'skills/store/publish': '发布技能',
  'skills/store/unpublish': '下架技能',
  'skills/store/approve': '审核通过技能',
  'skills/store/reject': '驳回技能',
  'skills/store/set_direct_show': '设置技能直显',
  'skills/store/remove_listing': '移除技能上架记录',
  // agents
  'agents/add_agent': '创建智能体',
  'agents/update_agent': '更新智能体',
  'agents/remove_agent': '删除智能体',
  'agents/approve_agent': '审核通过智能体',
  'agents/reject_agent': '驳回智能体',
  'agents/unpublish_agent': '下架智能体',
  'agents/save_builtin': '保存内置智能体定制',
  'agents/remove_builtin': '移除内置智能体定制',
  // mcp
  'mcp/servers': '添加 MCP 服务器',
  'mcp/servers/update': '更新 MCP 服务器',
  'mcp/servers/remove': '删除 MCP 服务器',
  'mcp/servers/start': '启动 MCP 服务器',
  'mcp/servers/stop': '停止 MCP 服务器',
  // config / site
  'config': '更新站点配置',
  'format-presets/save': '保存排版模板',
  'format-presets/remove': '删除排版模板',
  'format-presets/upload-template': '上传排版模板',
  // user prompts
  'user-prompts/save': '保存快捷提示词',
  'user-prompts/remove': '删除快捷提示词',
  // tools
  'tools/save': '保存工具配置',
  'tools/toggle': '切换工具启停',
  'tools/sync_catalog': '同步工具目录',
  // sessions（管理端会话日志为只读，无写操作）
  // auth
  'auth/login': '管理员登录',
  'auth/login_failed': '登录失败',
};

/** 通用动作兜底：按 path 尾段推断。 */
function fallbackAction(rest: string): string {
  const tail = rest.split('/').pop() || '';
  const map: Record<string, string> = {
    create: '创建', add: '创建', save: '保存', update: '更新',
    remove: '删除', delete: '删除', start: '启动', stop: '停止',
    toggle: '切换', sync: '同步', upload: '上传', install: '安装',
    uninstall: '卸载', approve: '审核通过', reject: '驳回',
    publish: '发布', unpublish: '下架',
  };
  return map[tail] || tail || '操作';
}

/** 生成动作中文描述。path 为完整请求路径。 */
export function describeAction(path: string): string {
  const rest = path.replace(/^\/api\//, '');
  if (ACTION_LABELS[rest]) return ACTION_LABELS[rest];
  const adminRest = path.replace(/^\/api\/admin\//, '');
  if (ACTION_LABELS[adminRest]) return ACTION_LABELS[adminRest];
  if (path.startsWith('/api/admin/')) return fallbackAction(adminRest);
  return fallbackAction(rest);
}

export interface AuditEntry {
  email: string;
  path: string;
  method: string;
  body?: any;
  ip?: string;
  userAgent?: string;
  status?: number;
  success?: boolean;
  durationMs?: number;
}

/** 写入一条审计日志（尽力而为，失败只打日志）。 */
export async function recordAudit(entry: AuditEntry): Promise<void> {
  try {
    let requestBody: string | null = null;
    if (entry.body !== undefined && entry.body !== null) {
      try {
        requestBody = JSON.stringify(sanitizeBody(entry.body));
        if (requestBody && requestBody.length > MAX_VALUE_LENGTH * 2) {
          requestBody = requestBody.slice(0, MAX_VALUE_LENGTH * 2) + '…[truncated]';
        }
      } catch {
        requestBody = '[unserializable]';
      }
    }
    await AuditLog.create({
      email: entry.email || '',
      module: entry.path.startsWith('/api/admin/') ? resolveModule(entry.path) : (entry.path.split('/')[2] || ''),
      action: describeAction(entry.path),
      method: entry.method,
      path: entry.path,
      requestBody,
      ip: entry.ip || '',
      userAgent: (entry.userAgent || '').slice(0, 500),
      status: entry.status ?? null,
      success: entry.success !== false,
      durationMs: entry.durationMs ?? null,
    } as any);
  } catch (err) {
    console.error('[audit] Failed to record audit log:', err);
  }
}

/** 审计模块中文名（前端筛选/展示用）。 */
export const MODULE_LABELS: Record<string, string> = {
  users: '用户管理',
  models: '模型管理',
  skills: '技能管理',
  agents: '智能体管理',
  mcp: 'MCP 管理',
  config: '站点配置',
  'format-presets': '排版模板',
  'user-prompts': '快捷提示词',
  tools: '工具管理',
  sessions: '会话日志',
  auth: '登录认证',
  admin: '其他',
};
