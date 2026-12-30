/** Permission mode presets (2026-12-27 三档重构):
 * - manual: 手动审批——危险操作由用户确认，灰色地带不看 trust
 * - auto:   自动审批（默认）——灰色地带沙箱内直接执行，模型显式 trust:false 才弹卡
 * - full-access: 完全访问——不经审批直接本机运行（硬黑名单兜底）
 */
export type PermissionMode = 'manual' | 'auto' | 'full-access';

const STORAGE_KEY = 'sally-permission-mode';

/** 读取 localStorage：仅认三档新值，其余一律回落 auto（新默认）。 */
export function getPermissionMode(): PermissionMode {
  const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
  if (raw === 'manual' || raw === 'auto' || raw === 'full-access') return raw;
  return 'auto';
}

export { STORAGE_KEY };
