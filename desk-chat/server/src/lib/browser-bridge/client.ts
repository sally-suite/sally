/**
 * Agent-loop client for the Electron main-process browser bridge (desk only).
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import { redactBrowserSnapshotContent } from '../browser-policy';

export type BrowserSnapshotRef = {
  ref: string;
  tag: string;
  label: string;
};

type BridgeConfig = { baseUrl: string; token: string };

let fileConfigCache: { cfg: BridgeConfig; mtimeMs: number } | null = null;

function bridgeConfigFilePath(): string {
  const userDir = process.env.SALLY_USER_DIR?.trim() || path.join(os.homedir(), '.Sally');
  return path.join(userDir, 'browser-bridge.json');
}

function invalidateFileBridgeConfig(): void {
  fileConfigCache = null;
}

function bridgeConfigFromFile(): BridgeConfig | null {
  const filePath = bridgeConfigFilePath();
  try {
    const stat = fs.statSync(filePath);
    if (fileConfigCache && fileConfigCache.mtimeMs === stat.mtimeMs) {
      return fileConfigCache.cfg;
    }
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const baseUrl = String(data.baseUrl ?? '').trim();
    const token = String(data.token ?? '').trim();
    if (baseUrl && token) {
      const cfg = { baseUrl: baseUrl.replace(/\/+$/, ''), token };
      fileConfigCache = { cfg, mtimeMs: stat.mtimeMs };
      return cfg;
    }
  } catch {
    /* file missing or invalid */
  }
  invalidateFileBridgeConfig();
  return null;
}

function bridgeConfigFromEnv(): BridgeConfig | null {
  const baseUrl = process.env.SALLY_BROWSER_BRIDGE_URL?.trim();
  const token = process.env.SALLY_BROWSER_BRIDGE_TOKEN?.trim();
  if (baseUrl && token) {
    return { baseUrl: baseUrl.replace(/\/+$/, ''), token };
  }
  return null;
}

/** Env first (child of Electron main), else ~/.Sally/browser-bridge.json (dev server). */
function bridgeConfig(): BridgeConfig | null {
  return bridgeConfigFromEnv() ?? bridgeConfigFromFile();
}

async function bridgeFetch(
  sessionId: string,
  pathSuffix: string,
  init: RequestInit = {},
  options?: { cfg?: BridgeConfig; retried?: boolean },
): Promise<Response> {
  const cfg = options?.cfg ?? bridgeConfig();
  if (!cfg) {
    throw new Error('Browser bridge is not available (not running in Sally desk?)');
  }
  const url = `${cfg.baseUrl}/v1/sessions/${encodeURIComponent(sessionId)}${pathSuffix}`;
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${cfg.token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(url, { ...init, headers });

  if (res.status === 401 && !options?.retried) {
    invalidateFileBridgeConfig();
    const fileCfg = bridgeConfigFromFile();
    const envCfg = bridgeConfigFromEnv();
    const candidates = [fileCfg, envCfg].filter(
      (c): c is BridgeConfig => Boolean(c && c.token !== cfg.token),
    );
    for (const nextCfg of candidates) {
      const retry = await bridgeFetch(sessionId, pathSuffix, init, {
        cfg: nextCfg,
        retried: true,
      });
      if (retry.status !== 401) return retry;
    }
  }

  return res;
}

export async function ensureBrowserSession(
  sessionId: string,
  options?: { partition?: string },
): Promise<void> {
  const body =
    options?.partition != null && options.partition !== ''
      ? JSON.stringify({ partition: options.partition })
      : undefined;
  const res = await bridgeFetch(sessionId, '', {
    method: 'PUT',
    body,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `ensureBrowserSession failed (${res.status})`);
  }
}

export async function browserGetPageUrl(sessionId: string): Promise<string | undefined> {
  const res = await bridgeFetch(sessionId, '', { method: 'GET' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return undefined;
  const url = typeof data.url === 'string' ? data.url : '';
  return url || undefined;
}

export async function browserCloseSession(sessionId: string): Promise<void> {
  const res = await bridgeFetch(sessionId, '', { method: 'DELETE' });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error?.message || `browser_close failed (${res.status})`);
  }
}

export async function browserNavigate(
  sessionId: string,
  url: string,
  options?: { partition?: string },
): Promise<string> {
  await ensureBrowserSession(sessionId, { partition: options?.partition });
  const res = await bridgeFetch(sessionId, '/navigate', {
    method: 'POST',
    body: JSON.stringify({ url, agent: true }),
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
  lines.push(redactBrowserSnapshotContent(data.text || ''));
  return lines.join('\n').trim();
}

export async function browserSnapshot(
  sessionId: string,
  options?: { partition?: string },
): Promise<string> {
  await ensureBrowserSession(sessionId, { partition: options?.partition });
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
  options?: { partition?: string },
): Promise<string> {
  await ensureBrowserSession(sessionId, { partition: options?.partition });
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