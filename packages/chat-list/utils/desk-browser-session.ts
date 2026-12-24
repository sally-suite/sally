/** Hide embedded WebContentsView layers (Electron main); safe no-op on web builds. */

/** Fired after a modal overlay closes so preview panels can call `setLayout` again. */
export const BROWSER_LAYOUT_RESYNC_EVENT = 'sally:browser-layout-resync';

export function requestDeskBrowserLayoutResync(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(BROWSER_LAYOUT_RESYNC_EVENT));
}

type DeskBrowserSessionApi = {
    hideAll?: () => Promise<{ ok?: boolean }>;
    hideSession?: (payload: { sessionId: string }) => Promise<{ ok?: boolean }>;
    setLayout?: (layout: {
        sessionId: string;
        x: number;
        y: number;
        width: number;
        height: number;
        visible: boolean;
    }) => Promise<{ ok?: boolean }>;
};

function deskBrowserApi(): DeskBrowserSessionApi | undefined {
    if (typeof window === 'undefined') return undefined;
    return (window as Window & { electronAPI?: { browser?: DeskBrowserSessionApi } }).electronAPI?.browser;
}

export async function hideAllDeskBrowserSessions(): Promise<void> {
    const api = deskBrowserApi();
    if (!api) return;
    if (api.hideAll) {
        await api.hideAll();
        return;
    }
}

export async function hideDeskBrowserSession(sessionId: string): Promise<void> {
    const api = deskBrowserApi();
    if (!api || !sessionId) return;
    if (api.hideSession) {
        await api.hideSession({ sessionId });
        return;
    }
    if (api.setLayout) {
        await api.setLayout({
            sessionId,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            visible: false,
        });
    }
}