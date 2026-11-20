/**
 * Deep links for document edit workspace (hash router under /chat).
 * filePath is project-relative; may contain slashes — encoded as a single path segment.
 */
import { getRemoteBaseUrl } from 'chat-list/local/remote';
import { getActiveBackendScope } from 'chat-list/service/backend-scope';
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
  const { origin, pathname } = window.location;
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
