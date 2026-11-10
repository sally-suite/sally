/**
 * Desk: scope-aware workspace file URL builder.
 * - 本地项目 → desk server origin（`/workspace/:projectId/...`，鉴权为服务端
 *   许可/企业会话，无需携带 token）。
 * - 远程项目 → 企业服务器 baseUrl（企业 `/workspace` 路由要求 `?token=JWT`）。
 */
import { getActiveBackendScope, getLocalDeskOrigin } from 'chat-list/service/backend-scope';
import { getRemoteTokenSync } from 'chat-list/local/remote';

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
  const origin = scope.kind === 'remote' ? scope.baseUrl : getLocalDeskOrigin();
  let url = `${origin}/workspace/${projectId}/${encoded}`;
  // Local desk server authenticates via server-side license/enterprise
  // session — no per-request token needed. Remote enterprise workspace
  // requires the enterprise JWT as a query token (iframe can't set headers).
  const attachToken = options?.includeToken !== false;
  const token = attachToken && scope.kind === 'remote' ? getRemoteTokenSync() : '';
  if (token) {
    const sep = url.includes('?') ? '&' : '?';
    url += `${sep}token=${encodeURIComponent(token)}`;
  }
  return url;
}

/**
 * Whether the preview iframe is same-origin with the app window, so the
 * annotator can reach iframe.contentDocument. Remote enterprise workspace
 * is cross-origin from the desk window → element annotation unavailable.
 */
export function canAccessIframeDom(): boolean {
  return getActiveBackendScope().kind === 'local';
}
