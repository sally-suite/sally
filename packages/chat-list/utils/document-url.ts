/**
 * Deep links for document edit workspace (hash router under /chat).
 * filePath is project-relative; may contain slashes — encoded as a single path segment.
 */
import { getRemoteBaseUrl } from 'chat-list/local/remote';
import { getActiveBackendScope } from 'chat-list/service/backend-scope';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
export function encodeFileRef(filePath: string): string {
  const normalized = filePath.replace(/^\/+/, '');
  return encodeURIComponent(normalized);
}

export function decodeFileRef(fileRef: string): string {
  try {
    return decodeURIComponent(fileRef);
  } catch {
    return fileRef;
  }
}

/** Origin + pathname of the chat SPA (e.g. https://host/chat). */
export function getChatSpaBase(): string {
  const { pathname } = window.location;
  // 移动端 WebView 的 origin 是本地壳（capacitor://localhost），聊天 SPA 只存在于企业服。
  // enter/desk 构建里 SHEET_CHAT_SITE 为空串，仍沿用页面 origin，行为不变。
  const origin = SHEET_CHAT_SITE || window.location.origin;
  if (pathname.includes('/chat')) {
    const idx = pathname.indexOf('/chat');
    return `${origin}${pathname.slice(0, idx + '/chat'.length)}`;
  }
  return `${origin}/chat`;
}

/**
 * Base for enterprise share links (document share / project join).
 * In the desk client the page origin is the local app, so links must point
 * at the logged-in enterprise server instead. Multi-enterprise: prefer the
 * ACTIVE per-source scope (the project's own server), then the legacy
 * default-source cache; the web/enterprise build keeps the page origin
 * (active scope is always local there).
 */
export function getShareSpaBase(): string {
  const scope = getActiveBackendScope();
  if (scope.kind === 'remote' && scope.baseUrl) {
    return `${(scope.baseUrl || '').trim().replace(/\/+$/, '')}/chat`;
  }
  const remote = (getRemoteBaseUrl() || '').trim().replace(/\/+$/, '');
  if (remote) return `${remote}/chat`;
  return getChatSpaBase();
}

export function buildDocumentEditUrl(projectId: number, filePath: string): string {
  const ref = encodeFileRef(filePath);
  // Desk 客户端（双后端模式）必须指向企业服务器；Web 版回退 window.location
  return `${getShareSpaBase()}#/p/${projectId}/edit/${ref}`;
}

export function parseDocumentEditHash(hash: string): { projectId: number; filePath: string } | null {
  const path = hash.replace(/^#?\/?/, '');
  const m = path.match(/^p\/(\d+)\/edit\/(.+)$/);
  if (!m) return null;
  const projectId = Number(m[1]);
  if (!Number.isFinite(projectId)) return null;
  const filePath = decodeFileRef(m[2]);
  if (!filePath) return null;
  return { projectId, filePath };
}
