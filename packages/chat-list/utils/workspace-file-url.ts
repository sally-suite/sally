import { getLocalStore, USER_TOKEN } from 'chat-list/local/local';

/**
 * Whether the preview iframe is same-origin with the app window (enterprise
 * Web serves /workspace from the same origin), so element annotation can
 * reach iframe.contentDocument. Desk overrides this in workspace-file-url.desk.ts.
 */
export function canAccessIframeDom(): boolean {
  return true;
}

/** Encode a project-relative path for `/workspace/:projectId/...` URLs. */
export function encodeWorkspaceFilePath(filePath: string): string {
  const normalized = filePath.replace(/^\/+/, '').split('/').filter(Boolean);
  return normalized.map((seg) => encodeURIComponent(seg)).join('/');
}

/**
 * Public URL to read a file from the user's project sandbox (same origin).
 * Relative links in HTML resolve against this URL's directory.
 */
/** Read project files via an enabled document share link (login required). */
export function buildWorkspaceShareFileUrl(
  shareToken: string,
  filePath: string,
  options?: { includeToken?: boolean },
): string {
  const encoded = encodeWorkspaceFilePath(filePath);
  const tokenSeg = encodeURIComponent(shareToken.trim());
  const { origin } = window.location;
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
  options?: {
    includeToken?: boolean;
    /** Desk build only: enterprise source owning the project — ignored here
     * (this variant always reads the same origin, i.e. the enterprise server). */
    sourceId?: string;
  },
): string {
  const encoded = encodeWorkspaceFilePath(filePath);
  const { origin } = window.location;
  let url = `${origin}/workspace/${projectId}/${encoded}`;
  const attachToken = options?.includeToken !== false;
  const token = attachToken ? getLocalStore(USER_TOKEN) || '' : '';
  const params = new URLSearchParams();
  if (token) params.set('token', token);
  if (typeof window !== 'undefined') {
    params.set('parentOrigin', window.location.origin);
  }
  const qs = params.toString();
  if (qs) url += `?${qs}`;
  return url;
}
