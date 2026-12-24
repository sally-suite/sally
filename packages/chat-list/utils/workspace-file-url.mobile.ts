/**
 * Mobile: workspace file URL builder for the Capacitor WebView.
 *
 * 页面 origin 是原生壳（capacitor://localhost），文件必须读自激活企业端；
 * 且 WebView 内没有企业会话 cookie，fetch(credentials:'include') 不会带上
 * 任何凭据 —— 与 desk 变体（会话 cookie 鉴权、URL 不带 token）不同，
 * 这里统一把 JWT 以 ?token= 附到 URL 上（服务端 authenticate-request 支持
 * query token）。否则弹窗里的文件下载/预览会 401。
 */
import { getActiveBackendScope, getLocalDeskOrigin, getLocalDeskScope } from 'chat-list/service/backend-scope';
import { getLocalStore, USER_TOKEN } from 'chat-list/local/local';

/** 激活企业端的 origin：本地 scope 的 baseUrl（site.mobile 已解析为绝对地址）。 */
function mobileOrigin(): string {
  const localBase = getLocalDeskScope().baseUrl;
  if (localBase) return localBase;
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
  const scope = getActiveBackendScope();
  const origin = scope.kind === 'remote' ? scope.baseUrl : mobileOrigin();
  let url = `${origin}/workspace/s/${tokenSeg}/${encoded}`;
  const attachToken = options?.includeToken !== false;
  const jwt = attachToken ? getLocalStore(USER_TOKEN) || '' : '';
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
  const origin = mobileOrigin();
  let url: string;
  if (scope.kind === 'remote') {
    const sourceId = options?.sourceId;
    const prefix = sourceId
      ? `workspace-remote/${encodeURIComponent(sourceId)}`
      : 'workspace-remote';
    url = `${origin}/${prefix}/${projectId}/${encoded}`;
  } else {
    url = `${origin}/workspace/${projectId}/${encoded}`;
  }
  if (typeof window !== 'undefined') {
    const sep = url.includes('?') ? '&' : '?';
    url += `${sep}parentOrigin=${encodeURIComponent(window.location.origin)}`;
  }
  const attachToken = options?.includeToken !== false;
  const jwt = attachToken ? getLocalStore(USER_TOKEN) || '' : '';
  if (jwt) {
    url += `${url.includes('?') ? '&' : '?'}token=${encodeURIComponent(jwt)}`;
  }
  return url;
}

/**
 * Same-origin assumption holds: workspace HTML is served from the active
 * enterprise server while the iframe runs in the native shell — annotation
 * cannot reach iframe.contentDocument, same as cross-origin desk sources.
 */
export function canAccessIframeDom(): boolean {
  return false;
}
