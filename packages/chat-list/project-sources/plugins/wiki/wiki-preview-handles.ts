import type { SourcePreviewHandle, WikiPreviewPayload, WorkspacePreviewState } from 'chat-list/project-sources/types';

function normalizeWikiPagePath(pagePath: string): string {
    let p = pagePath.replace(/^wiki\//, '');
    if (!p.endsWith('.md')) p = `${p}.md`;
    return p;
}

export function buildWikiPagePreviewHandle(
    sourceInstanceId: string,
    pagePath: string,
): WorkspacePreviewState {
    const relative = normalizeWikiPagePath(pagePath);
    const display = relative.replace(/\.md$/, '').split('/').pop() || relative;
    return {
        sourceInstanceId,
        handle: {
            key: `wiki-page:${relative}`,
            title: display,
            payload: { kind: 'wiki-page', pagePath: relative } satisfies WikiPreviewPayload,
        },
    };
}

export function buildWikiGraphPreviewHandle(sourceInstanceId: string): WorkspacePreviewState {
    return {
        sourceInstanceId,
        handle: {
            key: 'wiki-graph',
            title: 'Knowledge graph',
            payload: { kind: 'wiki-graph' } satisfies WikiPreviewPayload,
        },
    };
}

export function wikiPreviewHandleFromNavigatePath(
    sourceInstanceId: string,
    path: string,
): WorkspacePreviewState {
    if (path.includes('wikigraph') || path.startsWith('__graph__')) {
        return buildWikiGraphPreviewHandle(sourceInstanceId);
    }
    return buildWikiPagePreviewHandle(sourceInstanceId, path);
}

export function replaceHandlePayload(
    handle: SourcePreviewHandle,
    payload: WikiPreviewPayload,
): SourcePreviewHandle {
    const key = payload.kind === 'wiki-graph'
        ? 'wiki-graph'
        : `wiki-page:${payload.pagePath}`;
    return { ...handle, key, payload };
}