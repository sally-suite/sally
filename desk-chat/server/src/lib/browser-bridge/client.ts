/**
 * Agent-loop client for the Electron main-process browser bridge (desk only).
 */

import fs from 'fs';
import os from 'os';
import path from 'path';

export type BrowserSnapshotRef = {
  ref: string;
  tag: string;
  label: string;
};

let fileConfigCache: { baseUrl: string; token: string } | null | undefined;

function bridgeConfigFromFile(): { baseUrl: string; token: string } | null {
  if (fileConfigCache !== undefined) return fileConfigCache;
  const userDir = process.env.SALLY_USER_DIR?.trim() || path.join(os.homedir(), '.Sally');
  const filePath = path.join(userDir, 'browser-bridge.json');
  try {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const baseUrl = String(data.baseUrl ?? '').trim();
    const token = String(data.token ?? '').trim();
    if (baseUrl && token) {
      fileConfigCache = { baseUrl: baseUrl.replace(/\/+$/, ''), token };
      return fileConfigCache;
    }
  } catch {
    /* file missing or invalid */
  }
  fileConfigCache = null;
  return null;
}

function bridgeConfig(): { baseUrl: string; token: string } | null {
  const baseUrl = process.env.SALLY_BROWSER_BRIDGE_URL?.trim();
  const token = process.env.SALLY_BROWSER_BRIDGE_TOKEN?.trim();
  if (baseUrl && token) {
    return { baseUrl: baseUrl.replace(/\/+$/, ''), token };
  }
  return bridgeConfigFromFile();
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
  const hint = data.hint ? ` ${data.hint}` : '';
  return `Navigated to ${data.url || url} (${data.title || 'untitled'}).${hint}`;
}

function formatSnapshotBody(data: {
  url?: string;
  title?: string;
  text?: string;
  refs?: BrowserSnapshotRef[];
}): string {
  const lines = [
    `URL: ${data.url || ''}`,
    `Title: ${data.title || ''}`,
    '',
  ];
  if (data.refs?.length) {
    lines.push('Interactive elements (use ref with browser_click / browser_type):');
    for (const r of data.refs) {
      lines.push(`- ${r.ref} [${r.tag}] ${r.label}`);
    }
    lines.push('');
  }
  lines.push(data.text || '');
  return lines.join('\n').trim();
}

export async function browserSnapshot(sessionId: string): Promise<string> {
  await ensureBrowserSession(sessionId);
  const res = await bridgeFetch(sessionId, '/snapshot', { method: 'POST', body: '{}' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `browser_snapshot failed (${res.status})`);
  }
  return formatSnapshotBody(data);
}

export async function browserAct(
  sessionId: string,
  action: {
    action: 'click' | 'fill' | 'type' | 'press';
    ref?: string;
    text?: string;
    key?: string;
  },
): Promise<string> {
  await ensureBrowserSession(sessionId);
  const res = await bridgeFetch(sessionId, '/act', {
    method: 'POST',
    body: JSON.stringify(action),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `browser_act failed (${res.status})`);
  }
  return `Action ${action.action} succeeded.`;
}

export function isBrowserBridgeAvailable(): boolean {
  return bridgeConfig() !== null;
}