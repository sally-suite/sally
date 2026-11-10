import { normalizeBaseUrl, prepareAuthHeaders } from 'chat-list/service/backend-scope';
import { getRemoteBaseUrl, getRemoteToken } from 'chat-list/local/remote';

/** One-off enterprise API call without changing global BackendScope. */
export async function postRemoteApi<T = unknown>(
  path: string,
  body: Record<string, unknown> = {},
): Promise<T> {
  const base = normalizeBaseUrl(getRemoteBaseUrl());
  if (!base) {
    throw new Error('Remote server URL is not configured');
  }
  const token = await getRemoteToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const response = await fetch(`${base}${path.startsWith('/') ? path : `/api/${path}`}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `Remote request failed: ${response.status}`);
  }
  const res = await response.json();
  if (Object.prototype.hasOwnProperty.call(res, 'code')) {
    if (res.code === 0) return res.data as T;
    throw new Error(res.message || 'Remote API error');
  }
  return res as T;
}
