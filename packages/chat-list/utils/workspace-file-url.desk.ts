/**
 * Desk: scope-aware workspace file URL builder.
 * - 本地项目 → desk server origin（`/workspace/:projectId/...`，鉴权为服务端
 *   许可/企业会话，无需携带 token）。
 * - 远程项目 → 同源 `/workspace-remote/:sourceId/:projectId/...`（desk 服务端
 *   按源查表转发；sourceId 进路径段，iframe 内相对子资源自动继承）。旧项目
 *   无 sourceId 时回退 `/workspace-remote/:projectId/...`（默认会话）。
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
  options?: { includeToken?: boolean; sourceId?: string },
): string {
  const scope = getActiveBackendScope();
  const encoded = encodeWorkspaceFilePath(filePath);
  const origin = deskOrigin();
  if (scope.kind === 'remote') {
    const sourceId = options?.sourceId;
    const prefix = sourceId
      ? `workspace-remote/${encodeURIComponent(sourceId)}`
      : 'workspace-remote';
    let url = `${origin}/${prefix}/${projectId}/${encoded}`;
    if (typeof window !== 'undefined') {
      const sep = url.includes('?') ? '&' : '?';
      url += `${sep}parentOrigin=${encodeURIComponent(window.location.origin)}`;
    }
    return url;
  }
  return `${origin}/workspace/${projectId}/${encoded}`;
}

/**
 * Desk loads remote project HTML via same-origin `/workspace-remote` proxy.
 */
export function canAccessIframeDom(): boolean {
  return true;
}
