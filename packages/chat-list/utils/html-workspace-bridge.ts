/**
 * postMessage bridge between the desk SPA (parent) and HTML workspace pages
 * served from the enterprise origin (cross-origin iframe).
 */

export const HTML_WORKSPACE_BRIDGE_KIND = 'sally-html-workspace';

export type HtmlWorkspaceBridgeMessage = {
  kind: typeof HTML_WORKSPACE_BRIDGE_KIND;
  action: string;
  requestId?: string;
  payload?: unknown;
};

export type HtmlWorkspaceElementPayload = {
  selector: string;
  tagName: string;
  textPreview: string;
  outerHtmlSnippet: string;
  rect: { top: number; left: number; width: number; height: number };
};

export function parseWorkspaceIframeOrigin(src: string): string {
  try {
    return new URL(src, window.location.href).origin;
  } catch {
    return '';
  }
}

let requestSeq = 0;

export function postMessageToWorkspaceIframe<T = unknown>(
  iframe: HTMLIFrameElement,
  targetOrigin: string,
  action: string,
  payload: Record<string, unknown> = {},
  timeoutMs = 8000,
  responseAction?: string,
): Promise<T> {
  const win = iframe.contentWindow;
  if (!win || !targetOrigin) {
    return Promise.reject(new Error('Iframe not ready'));
  }
  const requestId = `hwb-${Date.now()}-${++requestSeq}`;
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      window.removeEventListener('message', onMessage);
      reject(new Error(`Workspace bridge timeout: ${action}`));
    }, timeoutMs);

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== targetOrigin) return;
      const data = event.data as HtmlWorkspaceBridgeMessage | undefined;
      if (!data || data.kind !== HTML_WORKSPACE_BRIDGE_KIND) return;
      if (data.requestId !== requestId) return;
      const expected = responseAction ?? action;
      if (data.action !== expected) return;
      window.clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      resolve(data.payload as T);
    };

    window.addEventListener('message', onMessage);
    win.postMessage(
      { kind: HTML_WORKSPACE_BRIDGE_KIND, action, requestId, ...payload },
      targetOrigin,
    );
  });
}

/** Map a parent-viewport point to iframe-local coords (accounts for CSS zoom on the wrapper). */
export function parentPointToIframeLocal(
  iframe: HTMLIFrameElement,
  clientX: number,
  clientY: number,
  zoomPercent = 100,
): { x: number; y: number } {
  const rect = iframe.getBoundingClientRect();
  const scale = Math.max(zoomPercent, 1) / 100;
  return {
    x: (clientX - rect.left) / scale,
    y: (clientY - rect.top) / scale,
  };
}

/** Map iframe-local element rect to fixed overlay coords on the parent page. */
export function iframeLocalRectToParent(
  iframe: HTMLIFrameElement,
  rect: { top: number; left: number; width: number; height: number },
  zoomPercent = 100,
): { top: number; left: number; width: number; height: number } {
  const frame = iframe.getBoundingClientRect();
  const scale = Math.max(zoomPercent, 1) / 100;
  return {
    top: frame.top + rect.top * scale,
    left: frame.left + rect.left * scale,
    width: rect.width * scale,
    height: rect.height * scale,
  };
}