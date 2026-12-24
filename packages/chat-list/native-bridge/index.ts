/**
 * Native capability bridge (single file, runtime detection).
 *
 * Why not index.mobile.ts / index.desk.ts variants: shared components (e.g.
 * nav-left/index.enter.tsx) import this module; a missing resolve breaks enter/desk
 * builds, and triple variants would duplicate the same logic. We detect
 * `globalThis.Capacitor` at runtime:
 * - Capacitor WebView → native plugins;
 * - browser (including Chrome device emulation) → standard Web APIs.
 *
 * Constraints:
 * 1. **No static `import '@capacitor/*'`**. Read plugins from
 *    `globalThis.Capacitor.Plugins.*` so enter/desk builds without Capacitor deps
 *    still bundle.
 * 2. **Do not use @capacitor/http**: it patches fetch globally and breaks
 *    `response.body.getReader()`, killing SSE streaming (docs §6.5).
 */

import { closeTopOverlay } from 'chat-list/utils/back-close';

type AnyPlugins = Record<string, any> | undefined;

function capacitorPlugins(): AnyPlugins {
    return (globalThis as any)?.Capacitor?.Plugins;
}

/** Whether the app runs inside a Capacitor native shell */
export function isNativeShell(): boolean {
    return !!(globalThis as any)?.Capacitor?.isNativePlatform?.();
}

/** Open a URL in the system browser or an external app (e.g. enterprise /admin) */
export async function openExternal(url: string): Promise<void> {
    if (!url) return;
    const Browser = capacitorPlugins()?.Browser;
    if (Browser?.openUrl) {
        await Browser.openUrl({ url });
        return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
}

/** Open with the system "Open with" sheet (documents, images, etc.) */
export async function openWith(url: string, mimeType?: string): Promise<void> {
    const Cap = (globalThis as any)?.Capacitor;
    const FileOpener = Cap?.Plugins?.FileOpener;
    if (FileOpener?.open) {
        await FileOpener.open({ filePath: url, contentType: mimeType });
        return;
    }
    await openExternal(url);
}

/** System share sheet */
export async function share(options: { title?: string; text?: string; url?: string }): Promise<boolean> {
    const Share = capacitorPlugins()?.Share;
    if (Share?.share) {
        await Share.share({ title: options.title, text: options.text, url: options.url });
        return true;
    }
    const nav = navigator as any;
    if (typeof nav.share === 'function') {
        try {
            await nav.share({ title: options.title, text: options.text, url: options.url });
            return true;
        } catch (e) {
            return false;
        }
    }
    if (options.text || options.url) {
        await copy(options.url || options.text || '');
    }
    return false;
}

/** Blob → base64 without the `data:` prefix (Filesystem.writeFile data format) */
function blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const result = String(reader.result || '');
            const idx = result.indexOf(',');
            resolve(idx >= 0 ? result.slice(idx + 1) : result);
        };
        reader.onerror = () => reject(reader.error || new Error('readAsDataURL failed'));
        reader.readAsDataURL(blob);
    });
}

/**
 * Mobile save: write bytes to the native cache dir, then open the system share sheet
 * (save to Files/Downloads, open in another app, forward, etc.).
 *
 * `<a download>` does not work: the Capacitor WebView has no download manager;
 * blob-URL "downloads" are no-ops.
 *
 * Native shell only. ok=false → caller should fall back to `<a download>`. Dismissing
 * the share sheet is still success (file is already on disk).
 */
export async function saveOrShareFile(
    blob: Blob,
    fileName: string,
): Promise<{ ok: boolean; error?: string }> {
    const Filesystem = capacitorPlugins()?.Filesystem;
    if (!Filesystem?.writeFile) {
        return { ok: false, error: 'Filesystem plugin unavailable' };
    }
    if (!blob) {
        return { ok: false, error: 'empty blob' };
    }
    let uri: string | undefined;
    try {
        const data = await blobToBase64(blob);
        const result = await Filesystem.writeFile({
            path: fileName,
            data,
            // Android getDirectory() expects uppercase ('CACHE'/'DATA'/...); 'Cache' → INVALID_DIR
            directory: 'CACHE',
            recursive: true,
        });
        uri = result?.uri;
    } catch (e: any) {
        console.warn('[native-bridge] writeFile failed:', e);
        return { ok: false, error: e?.message || String(e) };
    }
    if (!uri) {
        return { ok: false, error: 'writeFile returned no uri' };
    }
    const Share = capacitorPlugins()?.Share;
    if (Share?.share) {
        try {
            await Share.share({ title: fileName, files: [uri] });
        } catch (e) {
            // User dismissed share or no target app — file is already saved
            console.warn('[native-bridge] share file dismissed:', e);
        }
    }
    return { ok: true };
}

/** Copy text to the clipboard */
export async function copy(text: string): Promise<void> {
    const Clipboard = capacitorPlugins()?.Clipboard;
    if (Clipboard?.write) {
        await Clipboard.write({ string: text });
        return;
    }
    if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return;
    }
    // Fallback for non-secure contexts (file://, etc.)
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
}

/**
 * Android hardware back (native shell only).
 *
 * Capacitor 6 App registers an OnBackPressedCallback that consumes the back key:
 * - without a backButton listener it only goBack() when the WebView can go back;
 *   at the root it does nothing → the app never exits;
 * - listeners receive the event for custom handling.
 *
 * Policy: overlays first (drawer / notification sheet push history state via
 * utils/back-close.ts), then on chat home (#/ or #/p/:id) back exits the app;
 * on other routes, history.back().
 */
export function initHardwareBack(): void {
    const App = capacitorPlugins()?.App;
    if (!isNativeShell() || !App?.addListener) return;
    const flag = globalThis as any;
    if (flag.__sallyHardwareBackBound) return;
    flag.__sallyHardwareBackBound = true;

    const isChatRoot = () => {
        const hash = window.location.hash.replace(/^#/, '') || '/';
        return hash === '/' || /^\/p\/[^/]+\/?$/.test(hash);
    };

    App.addListener('backButton', ({ canGoBack }: { canGoBack: boolean }) => {
        // 有弹层（侧边抽屉/通知面板等）打开时，返回键只关弹层，不退出应用
        if (closeTopOverlay()) return;
        if (!isChatRoot() && canGoBack) {
            window.history.back();
            return;
        }
        App.exitApp?.();
    });
}

/**
 * Push registration: pass the device token to the caller for upload.
 * Real push is out of scope for this release; returns '' when the plugin is missing
 * so callers skip upload without error.
 */
export async function pushRegister(handler: (token: string) => Promise<void> | void): Promise<string> {
    const Push = capacitorPlugins()?.PushNotifications;
    if (!Push?.register) return '';
    await Push.register();
    const list = await Push.registered();
    const token = list?.registration?.pushToken || '';
    if (token) await handler(token);
    return token;
}