import type { EndNotePreviewPayload, WorkspacePreviewState } from 'chat-list/project-sources/types';

export function buildEndNoteAttachmentPreviewHandle(
    sourceInstanceId: string,
    path: string,
    options?: { recordId?: string; title?: string },
): WorkspacePreviewState {
    const fileName = path.replace(/^\/+/, '').split('/').pop() || path;
    const title = options?.title?.trim() || fileName;
    const key = options?.recordId ? `endnote:${options.recordId}` : `endnote-file:${path}`;
    return {
        sourceInstanceId,
        handle: {
            key,
            title,
            payload: {
                kind: 'endnote-attachment',
                path,
                recordId: options?.recordId,
            } satisfies EndNotePreviewPayload,
        },
    };
}