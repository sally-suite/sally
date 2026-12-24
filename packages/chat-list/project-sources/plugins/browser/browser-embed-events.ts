export const BROWSER_EMBED_OPEN_EVENT = 'sally:browser-embed-open';

export type BrowserEmbedOpenDetail = {
    instanceId: string;
    url?: string;
};

export function dispatchBrowserEmbedOpen(instanceId: string, url?: string) {
    window.dispatchEvent(
        new CustomEvent<BrowserEmbedOpenDetail>(BROWSER_EMBED_OPEN_EVENT, {
            detail: { instanceId, url },
        }),
    );
}

/** Passed via react-router `location.state` after navigating away from a library route. */
export type BrowserEmbedLocationState = {
    browserEmbedInstanceId?: string;
    browserEmbedUrl?: string;
};