import type { BrowserPreviewPayload, WorkspacePreviewState } from 'chat-list/project-sources/types';

export function buildBrowserEmbedPreviewHandle(sourceInstanceId: string): WorkspacePreviewState {
    return {
        sourceInstanceId,
        handle: {
            key: 'browser-embed',
            title: 'Browser',
            payload: { kind: 'browser-embed' } satisfies BrowserPreviewPayload,
        },
    };
}

export function browserPayloadFromHandle(payload: unknown): BrowserPreviewPayload | null {
    if (!payload || typeof payload !== 'object') return null;
    const kind = (payload as BrowserPreviewPayload).kind;
    if (kind === 'browser-embed') return payload as BrowserPreviewPayload;
    return null;
}