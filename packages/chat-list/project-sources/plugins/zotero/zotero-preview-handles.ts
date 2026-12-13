import type { WorkspacePreviewState, ZoteroPreviewPayload } from 'chat-list/project-sources/types';

export function buildZoteroAttachmentPreviewHandle(
    sourceInstanceId: string,
    path: string,
    options?: { itemKey?: string; title?: string },
): WorkspacePreviewState {
    const fileName = path.replace(/^\/+/, '').split('/').pop() || path;
    const title = options?.title?.trim() || fileName;
    const key = options?.itemKey ? `zotero:${options.itemKey}` : `zotero-file:${path}`;
    return {
        sourceInstanceId,
        handle: {
            key,
            title,
            payload: {
                kind: 'zotero-attachment',
                path,
                itemKey: options?.itemKey,
            } satisfies ZoteroPreviewPayload,
        },
    };
}