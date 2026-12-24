export type PermissionMode = 'read-only' | 'workspace-write' | 'full-access';

const STORAGE_KEY = 'sally-permission-mode';

export function getPermissionMode(): PermissionMode {
  const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
  return raw === 'read-only' || raw === 'full-access' ? raw : 'workspace-write';
}

export { STORAGE_KEY };