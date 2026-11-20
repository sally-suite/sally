import { normalizeBaseUrl, getLocalDeskOrigin } from 'chat-list/service/backend-scope';
import { clearSourceToken, clearAllSourceTokens } from 'chat-list/service/backend-scope';
import type { RemoteSourceInfo } from 'chat-list/local/remote';

export interface RemoteSession {
  token: string;
  url: string;
  email: string;
  sourceId?: string;
  sourceLabel?: string;
  /** Full source list from the server (default source mirrors the single-value cache). */
  sources?: RemoteSourceInfo[];
}

/**
 * Enterprise sources are owned by the local desk server (mirroring the Sally
 * online-activation flow): the server proxies to each enterprise server and
 * stores credentials server-side. Tokens returned here are only kept
 * client-side as a cache for direct remote-scope calls (models / chat_proxy /
 * file).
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
  const response = await fetch(`${getLocalDeskOrigin()}/sources/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: root, email, password }),
  });
  const result = await response.json();
  if (result.code === 0 && result.data?.token) {
    const source = result.data.source || {};
    return {
      token: result.data.token,
      url: source.baseUrl || root,
      email: source.email || email,
      sourceId: source.id,
      sourceLabel: source.label,
    };
  }
  throw new Error(result.message || 'Login failed');
}

/** Fetch the server-side default enterprise session (if any) to sync the client cache.
 * Returns `undefined` when the local server is unreachable (unknown state). */
export async function fetchRemoteSessionState(): Promise<RemoteSession | null | undefined> {
  try {
    const response = await fetch(`${getLocalDeskOrigin()}/auth/enterprise/state`, { method: 'GET' });
    if (!response.ok) return null;
    const result = await response.json();
    if (result.code === 0 && result.data?.authenticated && result.data?.token) {
      return {
        token: result.data.token,
        url: result.data.url,
        email: result.data.email,
        sources: Array.isArray(result.data.sources) ? result.data.sources : undefined,
      };
    }
    return null;
  } catch {
    return undefined;
  }
}

/** All connected sources with validity (no credentials). */
export async function fetchRemoteSources(): Promise<RemoteSourceInfo[]> {
  try {
    const response = await fetch(`${getLocalDeskOrigin()}/sources`, { method: 'GET' });
    if (!response.ok) return [];
    const result = await response.json();
    return Array.isArray(result?.data?.sources) ? result.data.sources : [];
  } catch {
    return [];
  }
}

/** Drop one source by id ('sally' clears Sally activation). */
export async function logoutSource(id: string): Promise<void> {
  try {
    await fetch(`${getLocalDeskOrigin()}/sources/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    clearSourceToken(id);
  } catch { /* ignore */ }
}

/** Drop the server-side default enterprise session (used on logout / remote 401). */
export async function logoutEnterpriseServer(): Promise<void> {
  try {
    await fetch(`${getLocalDeskOrigin()}/auth/enterprise/logout`, { method: 'POST' });
    clearAllSourceTokens();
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
