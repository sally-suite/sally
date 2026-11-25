/**
 * OnlyOffice plugin bridge — plugin-side relay (enterprise edition).
 *
 * The autostart doc-chat plugin (type:"system", this hidden iframe) runs inside
 * the DS editor iframe, two levels below the Sally parent page. Enterprise DS
 * does not license the Automation API (`createConnector`), so the parent page
 * drives the editor THROUGH this plugin: requests arrive over postMessage,
 * get executed via `Asc.plugin.callCommand` / `executeMethod` here, and the
 * results are relayed back to the top window.
 *
 * Envelope (must mirror packages/chat-list/utils/onlyoffice-plugin-bridge.ts):
 *   { kind: 'onlyoffice-bridge', action, requestId?, payload? }
 *
 *   plugin → top : action 'ready'         (no requestId, announces the bridge)
 *   top    → plugin : 'callCommand'       payload { code, scope, isClose, isCalc }
 *   top    → plugin : 'executeMethod'     payload { name, args }
 *   plugin → top : 'result'              payload { ok, value?, error? }
 */

const BRIDGE_KIND = 'onlyoffice-bridge';

// Origin of the parent page, learned from the first inbound message so that
// result payloads (document content) are not broadcast with '*'.
let parentOrigin: string | null = null;
// The plugin iframe is nested (parent page → editor iframe → plugin iframe).
const topWindow = window.top;

function postToTop(message: Record<string, unknown>): void {
    try {
        topWindow.postMessage(message, parentOrigin || '*');
    } catch (e) {
        // Cross-origin failure: fall back to '*' so the bridge still works.
        try {
            topWindow.postMessage(message, '*');
        } catch (e2) {
            // eslint-disable-next-line no-console
            console.warn('[onlyoffice-bridge] postMessage to top failed:', e2);
        }
    }
}

function sendReady(): void {
    postToTop({ kind: BRIDGE_KIND, action: 'ready' });
}

function sendResult(requestId: string, ok: boolean, value: unknown, error?: string): void {
    if (!requestId) return;
    postToTop({
        kind: BRIDGE_KIND,
        action: 'result',
        requestId,
        payload: ok ? { ok: true, value } : { ok: false, error },
    });
}

function pluginApi(): any {
    return (window as any).Asc?.plugin;
}

/**
 * Document context pushed by the parent page (no requestId, fire-and-forget).
 * Stored globally; the collaboration menu item forwards it to the collab.html
 * panel as URL query params when the user opens the panel.
 */
function handleSetDocContext(payload: any): void {
    const ctx = payload || {};
    if (ctx.projectId === undefined || ctx.projectId === null || !ctx.filePath) {
        // eslint-disable-next-line no-console
        console.warn('[onlyoffice-bridge] setDocContext missing projectId/filePath:', ctx);
        return;
    }
    (window as any).__sallyDocContext = {
        projectId: Number(ctx.projectId),
        filePath: String(ctx.filePath || ''),
        shareToken: ctx.shareToken ? String(ctx.shareToken) : undefined,
        token: ctx.token ? String(ctx.token) : undefined,
    };
    window.dispatchEvent(new CustomEvent('sally-doc-context'));
}

export function getDocContext(): { projectId: number; filePath: string; shareToken?: string } | null {
    const ctx = (window as any).__sallyDocContext;
    return ctx && Number.isFinite(ctx.projectId) && ctx.filePath ? ctx : null;
}

function handleCallCommand(requestId: string, payload: any): void {
    const plugin = pluginApi();
    if (!plugin || typeof plugin.callCommand !== 'function') {
        sendResult(requestId, false, null, 'Asc.plugin.callCommand unavailable in plugin frame');
        return;
    }
    try {
        // Recreate the closure sent as source code by the parent page — the same
        // trick the Automation API uses — and restore its scope variables.
        const factory = new Function(`return (${payload.code})`);
        const commandFn = factory();
        if (payload.scope && typeof payload.scope === 'object') {
            const Asc = (window as any).Asc;
            Asc.scope = Object.assign({}, Asc.scope || {}, payload.scope);
        }
        plugin.callCommand(
            commandFn,
            payload.isCalc !== false,
            payload.isClose === true,
            (returnValue: unknown) => {
                sendResult(requestId, true, returnValue, undefined);
            }
        );
    } catch (e: any) {
        sendResult(requestId, false, null, String(e?.message || e));
    }
}

function handleExecuteMethod(requestId: string, payload: any): void {
    const plugin = pluginApi();
    if (!plugin || typeof plugin.executeMethod !== 'function') {
        sendResult(requestId, false, null, 'Asc.plugin.executeMethod unavailable in plugin frame');
        return;
    }
    try {
        plugin.executeMethod(payload.name, payload.args || [], (value: unknown) => {
            sendResult(requestId, true, value, undefined);
        });
    } catch (e: any) {
        sendResult(requestId, false, null, String(e?.message || e));
    }
}

window.addEventListener('message', (event: MessageEvent) => {
    const data = event.data;
    if (!data || data.kind !== BRIDGE_KIND) return;
    // Learn the parent origin from any inbound bridge message.
    try {
        parentOrigin = event.origin || parentOrigin;
    } catch (e) { /* keep previous */ }
    if (!data.requestId) {
        // One-way pushes (no requestId) — currently only setDocContext.
        if (data.action === 'setDocContext') {
            handleSetDocContext(data.payload);
        }
        return;
    }
    if (data.action === 'callCommand') {
        handleCallCommand(data.requestId, data.payload || {});
    } else if (data.action === 'executeMethod') {
        handleExecuteMethod(data.requestId, data.payload || {});
    } else {
        sendResult(data.requestId, false, null, `Unknown bridge action: ${data.action}`);
    }
});

// Announce the bridge as soon as the plugin SDK is usable, and re-announce
// periodically in case the parent listener was not registered yet (it only
// starts waiting on the editor's onDocumentReady event). Repeat announcements
// are harmless: the parent simply refreshes its message source.
(function announceReady() {
    let attempts = 0;
    const timer = window.setInterval(() => {
        attempts += 1;
        const plugin = pluginApi();
        if (
            plugin &&
            (typeof plugin.callCommand === 'function' || typeof plugin.executeMethod === 'function')
        ) {
            sendReady();
        }
        if (attempts >= 30) {
            window.clearInterval(timer);
        }
    }, 1000);
})();
