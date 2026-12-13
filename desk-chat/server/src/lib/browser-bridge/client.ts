/**
 * Agent-loop client for the Electron main-process browser bridge (desk only).
 */

function bridgeConfig(): { baseUrl: string; token: string } | null {
  const baseUrl = process.env.SALLY_BROWSER_BRIDGE_URL?.trim();
  const token = process.env.SALLY_BROWSER_BRIDGE_TOKEN?.trim();
  if (!baseUrl || !token) return null;
  return { baseUrl: baseUrl.replace(/\/+$/, ''), token };
}

async function bridgeFetch(
  sessionId: string,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const cfg = bridgeConfig();
  if (!cfg) {
    throw new Error('Browser bridge is not available (not running in Sally desk?)');
  }
  const url = `${cfg.baseUrl}/v1/sessions/${encodeURIComponent(sessionId)}${path}`;
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${cfg.token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(url, { ...init, headers });
  return res;
}

export async function ensureBrowserSession(sessionId: string): Promise<void> {
  const res = await bridgeFetch(sessionId, '', { method: 'PUT' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `ensureBrowserSession failed (${res.status})`);
  }
}

export async function browserNavigate(sessionId: string, url: string): Promise<string> {
  await ensureBrowserSession(sessionId);
  const res = await bridgeFetch(sessionId, '/navigate', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `browser_navigate failed (${res.status})`);
  }
  return `Navigated to ${data.url || url} (${data.title || 'untitled'})`;
}

export async function browserSnapshot(sessionId: string): Promise<string> {
  await ensureBrowserSession(sessionId);
  const res = await bridgeFetch(sessionId, '/snapshot', { method: 'POST', body: '{}' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `browser_snapshot failed (${res.status})`);
  }
  const lines = [
    `URL: ${data.url || ''}`,
    `Title: ${data.title || ''}`,
    '',
    data.text || '',
  ];
  return lines.join('\n').trim();
}

export function isBrowserBridgeAvailable(): boolean {
  return bridgeConfig() !== null;
}