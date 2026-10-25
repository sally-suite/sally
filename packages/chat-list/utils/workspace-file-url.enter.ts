import { getLocalStore, USER_TOKEN } from 'chat-list/local/local';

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
  options?: { includeToken?: boolean },
): string {
  const encoded = encodeWorkspaceFilePath(filePath);
  const { origin } = window.location;
  let url = `${origin}/workspace/${projectId}/${encoded}`;
  const attachToken = options?.includeToken !== false;
  const token = attachToken ? getLocalStore(USER_TOKEN) || '' : '';
  if (token) {
    const sep = url.includes('?') ? '&' : '?';
    url += `${sep}token=${encodeURIComponent(token)}`;
  }
  return url;
}
