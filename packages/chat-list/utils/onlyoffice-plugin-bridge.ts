/**
 * OnlyOffice plugin bridge (enterprise edition path).
 *
 * Enterprise Document Server builds do not license the Automation API
 * (`createConnector`), so the document-agent loop running in the parent page
 * cannot drive the editor directly. Instead an autostart plugin (hosted by the
 * enterprise server, injected into the editor config) executes
 * `Asc.plugin.callCommand` / `executeMethod` inside the editor and relays
 * requests from the parent page over postMessage.
 *
 * Protocol (both directions use the same envelope):
 *   { kind: 'onlyoffice-bridge', action, requestId?, payload? }
 *
 *   plugin → parent : action 'ready'            (no requestId)
 *   parent → plugin : action 'callCommand'      payload { code, scope, isClose, isCalc }
 *   parent → plugin : action 'executeMethod'    payload { name, args }
 *   plugin → parent : action 'result'           payload { ok, value?, error? }
 *   plugin → parent : action 'event'            payload { name, args } (reserved)
 */

import type { OnlyOfficeAutomationConnector } from './onlyoffice-enterprise-connector';

const BRIDGE_KIND = 'onlyoffice-bridge';

interface BridgeMessage {
  kind: string;
  action: string;
  requestId?: string;
  payload?: Record<string, unknown>;
}

type PendingEntry = {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: number;
};

let pluginSource: MessageEventSource | null = null;
let pluginOrigin = '*';
let listening = false;
let readyWaiters: Array<() => void> = [];
const pending = new Map<string, PendingEntry>();
let requestSeq = 0;

function handleBridgeEvent(event: MessageEvent): void {
  const data = event.data as BridgeMessage | undefined;
  if (!data || data.kind !== BRIDGE_KIND) return;
  if (data.action === 'ready') {
    pluginSource = event.source;
    try {
      pluginOrigin = event.origin || '*';
    } catch {
      pluginOrigin = '*';
    }
    const waiters = readyWaiters;
    readyWaiters = [];
    waiters.forEach((w) => w());
    window.dispatchEvent(new CustomEvent('onlyoffice-bridge-ready'));
    return;
  }
  if (!data.requestId) return;
  const entry = pending.get(data.requestId);
  if (!entry) return;
  pending.delete(data.requestId);
  window.clearTimeout(entry.timer);
  const payload = (data.payload || {}) as { ok?: boolean; value?: unknown; error?: string };
  if (payload.ok) {
    entry.resolve(payload.value);
  } else {
    entry.reject(new Error(payload.error || 'OnlyOffice plugin bridge call failed'));
  }
}

function ensureListener(): void {
  if (listening) return;
  listening = true;
  window.addEventListener('message', handleBridgeEvent);
}

function postToPlugin(action: string, payload: Record<string, unknown>): boolean {
  if (!pluginSource) return false;
  const message: BridgeMessage = { kind: BRIDGE_KIND, action, payload };
  try {
    (pluginSource as Window).postMessage(message, pluginOrigin);
    return true;
  } catch (e) {
    console.warn('[onlyoffice-bridge] postMessage failed:', e);
    return false;
  }
}

function request(action: string, payload: Record<string, unknown>, timeoutMs = 120_000): Promise<unknown> {
  ensureListener();
  if (!pluginSource) {
    return Promise.reject(new Error('OnlyOffice plugin bridge not ready（企业版插件未加载或未握手）'));
  }
  const requestId = `req-${Date.now()}-${++requestSeq}`;
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      pending.delete(requestId);
      reject(new Error(`OnlyOffice plugin bridge timeout: ${action}`));
    }, timeoutMs);
    pending.set(requestId, { resolve, reject, timer });
    if (!postToPlugin(action, { ...payload, requestId })) {
      window.clearTimeout(timer);
      pending.delete(requestId);
      reject(new Error('OnlyOffice plugin bridge target unavailable'));
    }
  });
}

/** Wait until the autostart plugin announces the bridge (or timeout). */
export function waitForOnlyOfficePluginBridge(timeoutMs = 60_000): Promise<boolean> {
  ensureListener();
  if (pluginSource) return Promise.resolve(true);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener('onlyoffice-bridge-ready', onReady);
      resolve(ok);
    };
    const onReady = () => finish(true);
    window.addEventListener('onlyoffice-bridge-ready', onReady);
    const timer = window.setTimeout(() => finish(false), timeoutMs);
  });
}

/**
 * Build an `OnlyOfficeAutomationConnector`-compatible connector backed by the
 * plugin bridge. The command function is serialized (`func.toString()`) and
 * re-created inside the plugin sandbox — the same trick the Automation API
 * uses — so existing doc/sheet/slide tools work unchanged.
 */
export function createPluginBridgeConnector(): OnlyOfficeAutomationConnector {
  ensureListener();
  return {
    callCommand: (
      commandFn: () => unknown,
      callback?: (returnValue: unknown) => void,
      isNoCalc?: boolean
    ): void => {
      const scope = ((window as any).Asc?.scope || {}) as Record<string, unknown>;
      request('callCommand', {
        // Stringify so the plugin side can recreate the closure via new Function.
        code: commandFn.toString(),
        scope,
        isClose: false,
        // isNoCalc (Automation) is the inverse of the plugin-side isCalc.
        isCalc: !isNoCalc,
      })
        .then((value) => callback?.(value))
        .catch((err: Error) => {
          console.warn('[onlyoffice-bridge] callCommand failed:', err);
          callback?.(null);
        });
    },
    executeMethod: (
      name: string,
      args: unknown[] | null,
      callback: (value: unknown) => void
    ): void => {
      request('executeMethod', { name, args: args || [] })
        .then((value) => callback(value))
        .catch((err: Error) => {
          console.warn('[onlyoffice-bridge] executeMethod failed:', err);
          callback(null);
        });
    },
    attachEvent: (name: string, callback: (...args: unknown[]) => void): void => {
      const handler = (ev: MessageEvent) => {
        const data = ev.data as BridgeMessage | undefined;
        if (!data || data.kind !== BRIDGE_KIND || data.action !== 'event') return;
        const payload = (data.payload || {}) as { name?: string; args?: unknown[] };
        if (payload.name === name) callback(...(payload.args || []));
      };
      (window as any).__onlyofficeBridgeEventHandlers = (window as any).__onlyofficeBridgeEventHandlers || {};
      (window as any).__onlyofficeBridgeEventHandlers[name] = handler;
      window.addEventListener('message', handler);
    },
    detachEvent: (name: string): void => {
      const handlers = (window as any).__onlyofficeBridgeEventHandlers;
      if (handlers?.[name]) {
        window.removeEventListener('message', handlers[name]);
        delete handlers[name];
      }
    },
    disconnect: (): void => {
      pluginSource = null;
    },
  };
}

export function isOnlyOfficePluginBridgeReady(): boolean {
  return pluginSource != null;
}

/** Document context pushed to the plugin (used by the in-plugin collaboration panel). */
export interface OnlyOfficePluginDocContext {
  projectId: number;
  filePath: string;
  shareToken?: string;
  /** Bearer token passed through for the plugin panel (same-origin fallback reads localStorage). */
  token?: string;
}

/**
 * Fire-and-forget push of the current document context to the plugin iframe.
 * The plugin stores it and passes it to the collaboration panel (collab.html)
 * as URL query params. If the bridge is not ready yet, the send is deferred
 * until the plugin announces 'ready'.
 */
export function sendOnlyOfficePluginDocContext(doc: OnlyOfficePluginDocContext): void {
  ensureListener();
  const send = () => postToPlugin('setDocContext', { ...doc });
  if (pluginSource) {
    send();
    return;
  }
  window.addEventListener('onlyoffice-bridge-ready', () => send(), { once: true });
}
