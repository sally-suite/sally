import { getLocalStore, setLocalStore } from 'chat-list/local/local';

export const REMOTE_BASE_URL_KEY = 'desk-remote-base-url';
export const REMOTE_TOKEN_KEY = 'desk-remote-enterprise-token';
export const REMOTE_EMAIL_KEY = 'desk-remote-enterprise-email';
export const ALLOW_LOCAL_MODELS_KEY = 'desk-allow-local-models-when-remote';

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

export function getAllowLocalModelsWhenRemote(): boolean {
  return getLocalStore(ALLOW_LOCAL_MODELS_KEY) === '1';
}

export function setAllowLocalModelsWhenRemote(allow: boolean): void {
  setLocalStore(ALLOW_LOCAL_MODELS_KEY, allow ? '1' : '0');
}
