import type { OpenPreviewOptions } from 'chat-list/pages/chat/use-file-preview';
import { browserPayloadFromHandle } from 'chat-list/project-sources/plugins/browser/browser-preview-handles';
import type {
    SourcePreviewHandle,
    WikiPreviewPayload,
    WorkspacePreviewState,
    ZoteroPreviewPayload,
    EndNotePreviewPayload,
} from 'chat-list/project-sources/types';

export const PLUGIN_OWNED_FILE_PREVIEW_OPTS: OpenPreviewOptions = {
    store: 'project',
    persistSession: false,
};

export function wikiPayloadFromHandle(handle: SourcePreviewHandle): WikiPreviewPayload | null {
    const payload = handle.payload;
    if (!payload || typeof payload !== 'object') return null;
    const kind = (payload as WikiPreviewPayload).kind;
    if (kind === 'wiki-page' || kind === 'wiki-graph') {
        return payload as WikiPreviewPayload;
    }
    return null;
}

export function projectFilePathForWikiPayload(payload: WikiPreviewPayload): string | null {
    if (payload.kind !== 'wiki-page') return null;
    return `wiki/${payload.pagePath}`;
}

export function endnotePayloadFromHandle(handle: SourcePreviewHandle): EndNotePreviewPayload | null {
    const payload = handle.payload;
    if (!payload || typeof payload !== 'object') return null;
    const kind = (payload as EndNotePreviewPayload).kind;
    if (kind === 'endnote-attachment') {
        return payload as EndNotePreviewPayload;
    }
    return null;
}

export function zoteroPayloadFromHandle(handle: SourcePreviewHandle): ZoteroPreviewPayload | null {
    const payload = handle.payload;
    if (!payload || typeof payload !== 'object') return null;
    const kind = (payload as ZoteroPreviewPayload).kind;
    if (kind === 'zotero-attachment') {
        return payload as ZoteroPreviewPayload;
    }
    return null;
}

/** Project-relative path for the shared file loader, or null when preview is non-file UI. */
export function projectFilePathForPluginHandle(handle: SourcePreviewHandle): string | null {
    const wiki = wikiPayloadFromHandle(handle);
    if (wiki) {
        if (wiki.kind === 'wiki-graph') return null;
        return projectFilePathForWikiPayload(wiki);
    }
    const zotero = zoteroPayloadFromHandle(handle);
    if (zotero) return zotero.path.replace(/^\/+/, '');
    const endnote = endnotePayloadFromHandle(handle);
    if (endnote) return endnote.path.replace(/^\/+/, '');
    return null;
}

export function syncFilePreviewForHandle(
    handle: SourcePreviewHandle,
    openPreview: (path: string, opts?: OpenPreviewOptions) => Promise<void>,
    closePreview: () => void,
): void {
    const wiki = wikiPayloadFromHandle(handle);
    if (wiki?.kind === 'wiki-graph') {
        closePreview();
        return;
    }
    if (browserPayloadFromHandle(handle.payload)) {
        closePreview();
        return;
    }
    const path = projectFilePathForPluginHandle(handle);
    if (path) void openPreview(path, PLUGIN_OWNED_FILE_PREVIEW_OPTS);
    else closePreview();
}

/** After plugin preview state is set, load or clear the shared file preview loader. */
export function syncFilePreviewForPluginState(
    state: WorkspacePreviewState,
    openPreview: (path: string, opts?: OpenPreviewOptions) => Promise<void>,
    closePreview: () => void,
): void {
    syncFilePreviewForHandle(state.handle, openPreview, closePreview);
}
