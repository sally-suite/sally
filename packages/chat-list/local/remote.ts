import { getLocalStore, setLocalStore } from 'chat-list/local/local';

export const REMOTE_BASE_URL_KEY = 'desk-remote-base-url';
export const REMOTE_TOKEN_KEY = 'desk-remote-enterprise-token';
export const REMOTE_EMAIL_KEY = 'desk-remote-enterprise-email';
export const REMOTE_SOURCES_KEY = 'desk-remote-sources';

/** One entry of the sources list cached from GET /sources (no credentials). */
export interface RemoteSourceInfo {
  id: string;
  kind: 'local' | 'sally' | 'enterprise';
  label: string;
  baseUrl: string;
  email: string;
  status: string;
}

export function getRemoteBaseUrl(): string {
  return (getLocalStore(REMOTE_BASE_URL_KEY) as string) || '';
}

export function setRemoteBaseUrl(url: string): void {
  const normalized = (url || '').trim().replace(/\/+$/, '');
  setLocalStore(REMOTE_BASE_URL_KEY, normalized);
}

export function getRemoteToken(): Promise<string> {
  return Promise.resolve(getRemoteTokenSync());
}

export function getRemoteTokenSync(): string {
  return (getLocalStore(REMOTE_TOKEN_KEY) as string) || '';
}

export function setRemoteToken(token: string): void {
  setLocalStore(REMOTE_TOKEN_KEY, token || '');
}

export function getRemoteEmail(): string {
  return (getLocalStore(REMOTE_EMAIL_KEY) as string) || '';
}

export function setRemoteEmail(email: string): void {
  setLocalStore(REMOTE_EMAIL_KEY, email || '');
}

export function clearRemoteSession(): void {
  setLocalStore(REMOTE_TOKEN_KEY, '');
  setLocalStore(REMOTE_EMAIL_KEY, '');
}

export function isRemoteConfigured(): boolean {
  return !!getRemoteBaseUrl();
}

export function isRemoteAuthenticated(): boolean {
  return isRemoteConfigured() && !!getLocalStore(REMOTE_TOKEN_KEY);
}

/** Full source list cached from the local desk server (default source kept in the single-value keys above). */
export function getRemoteSources(): RemoteSourceInfo[] {
  try {
    const raw = getLocalStore(REMOTE_SOURCES_KEY) as string;
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function setRemoteSources(sources: RemoteSourceInfo[]): void {
  setLocalStore(REMOTE_SOURCES_KEY, JSON.stringify(sources || []));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('remote_sources_changed'));
  }
}

/** Compact server address for group sub-lines (scheme + trailing slash removed). */
export function formatSourceUrl(baseUrl: string): string {
  return (baseUrl || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}
