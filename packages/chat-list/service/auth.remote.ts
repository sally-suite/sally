import { normalizeBaseUrl, getLocalDeskOrigin } from 'chat-list/service/backend-scope';

export interface RemoteSession {
  token: string;
  url: string;
  email: string;
}

/**
 * Enterprise login is owned by the local desk server (mirroring the Sally
 * online-activation flow): the server proxies to the enterprise server and
 * stores the session server-side. The returned token is only kept client-side
 * as a cache for direct remote-scope calls (models / chat_proxy / file).
 *
 * NOTE: always target the LOCAL desk server origin — `SHEET_CHAT_SITE` may
 * point at the enterprise/admin server in some deployments.
 */
export async function loginRemoteByEmail(
  baseUrl: string,
  email: string,
  password: string,
): Promise<RemoteSession> {
  const root = normalizeBaseUrl(baseUrl);
  const response = await fetch(`${getLocalDeskOrigin()}/auth/enterprise/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: root, email, password }),
  });
  const result = await response.json();
  if (result.code === 0 && result.data?.token) {
    return result.data;
  }
  throw new Error(result.message || 'Login failed');
}

/** Fetch the server-side enterprise session (if any) to sync the client cache.
 * Returns `undefined` when the local server is unreachable (unknown state). */
export async function fetchRemoteSessionState(): Promise<RemoteSession | null | undefined> {
  try {
    const response = await fetch(`${getLocalDeskOrigin()}/auth/enterprise/state`, { method: 'GET' });
    if (!response.ok) return null;
    const result = await response.json();
    if (result.code === 0 && result.data?.authenticated && result.data?.token) {
      return { token: result.data.token, url: result.data.url, email: result.data.email };
    }
    return null;
  } catch {
    return undefined;
  }
}

/** Drop the server-side enterprise session (used on logout / remote 401). */
export async function logoutEnterpriseServer(): Promise<void> {
  try {
    await fetch(`${getLocalDeskOrigin()}/auth/enterprise/logout`, { method: 'POST' });
  } catch { /* ignore */ }
}

export async function testRemoteServer(baseUrl: string): Promise<boolean> {
  const root = normalizeBaseUrl(baseUrl);
  if (!root) return false;
  try {
    const res = await fetch(`${root}/health`, { method: 'GET' });
    return res.ok;
  } catch {
    try {
      const res = await fetch(`${root}/api/server-config`, { method: 'GET' });
      return res.ok;
    } catch {
      return false;
    }
  }
}
