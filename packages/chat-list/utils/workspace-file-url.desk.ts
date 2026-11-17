/**
 * Desk: scope-aware workspace file URL builder.
 * - 本地项目 → desk server origin（`/workspace/:projectId/...`，鉴权为服务端
 *   许可/企业会话，无需携带 token）。
 * - 远程项目 → 同源 `/workspace-remote/:projectId/...`（desk 服务端用企业会话代转发）。
 */
import { getActiveBackendScope, getLocalDeskOrigin } from 'chat-list/service/backend-scope';
import { getRemoteTokenSync } from 'chat-list/local/remote';

function deskOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return getLocalDeskOrigin();
}

/** Encode a project-relative path for `/workspace/:projectId/...` URLs. */
export function encodeWorkspaceFilePath(filePath: string): string {
  const normalized = filePath.replace(/^\/+/, '').split('/').filter(Boolean);
  return normalized.map((seg) => encodeURIComponent(seg)).join('/');
}

/** Read project files via an enabled document share link (login required). */
export function buildWorkspaceShareFileUrl(
  shareToken: string,
  filePath: string,
  options?: { includeToken?: boolean },
): string {
  const encoded = encodeWorkspaceFilePath(filePath);
  const tokenSeg = encodeURIComponent(shareToken.trim());
  // Document share only exists on the enterprise server.
  const origin = getActiveBackendScope().kind === 'remote'
    ? getActiveBackendScope().baseUrl
    : window.location.origin;
  let url = `${origin}/workspace/s/${tokenSeg}/${encoded}`;
  const attachToken = options?.includeToken !== false;
  const jwt = attachToken ? getRemoteTokenSync() : '';
  if (jwt) {
    url += `?token=${encodeURIComponent(jwt)}`;
  }
  return url;
}

export function buildWorkspaceFileUrl(
  projectId: number,
  filePath: string,
  options?: { includeToken?: boolean },
): string {
  const scope = getActiveBackendScope();
  const encoded = encodeWorkspaceFilePath(filePath);
  const origin = deskOrigin();
  const prefix = scope.kind === 'remote' ? 'workspace-remote' : 'workspace';
  let url = `${origin}/${prefix}/${projectId}/${encoded}`;
  if (scope.kind === 'remote' && typeof window !== 'undefined') {
    const sep = url.includes('?') ? '&' : '?';
    url += `${sep}parentOrigin=${encodeURIComponent(window.location.origin)}`;
  }
  return url;
}

/**
 * Desk loads remote project HTML via same-origin `/workspace-remote` proxy.
 */
export function canAccessIframeDom(): boolean {
  return true;
}
