import type { PreviewStoreKind } from 'chat-list/pages/chat/use-file-preview';

/**
 * Global preview intents from chat markdown, tools, or agents.
 * Listeners: `useWorkspaceFilePreview` on chat home (+ skills shell for files only).
 * No document paths are written to the URL (see design §8.5).
 */

export const WIKI_NAVIGATE_EVENT = 'wiki_navigate';
export const OPEN_FILE_PREVIEW_EVENT = 'open_file_preview';

/** Resolved wiki path or page path from `wikiResolveLink` → project-relative `wiki/….md`. */
export function normalizeWikiContentPath(wikiPath: string): string {
    const trimmed = (wikiPath || '').replace(/^\/+/, '');
    if (!trimmed) return 'wiki/';
    if (trimmed.startsWith('wiki/')) return trimmed;
    const body = trimmed.endsWith('.md') ? trimmed : `${trimmed}.md`;
    return `wiki/${body}`;
}

export function dispatchWikiNavigate(pagePath: string): void {
    if (typeof window === 'undefined') return;
    const path = normalizeWikiContentPath(pagePath);
    window.dispatchEvent(new CustomEvent(WIKI_NAVIGATE_EVENT, { detail: { path } }));
}

export function dispatchOpenFilePreview(path: string, store: PreviewStoreKind = 'project'): void {
    if (typeof window === 'undefined') return;
    const normalized = (path || '').replace(/^\/+/, '');
    if (!normalized) return;
    window.dispatchEvent(
        new CustomEvent(OPEN_FILE_PREVIEW_EVENT, { detail: { path: normalized, store } }),
    );
}

export type WorkspaceContentOpenOptions = {
    store?: PreviewStoreKind;
};

/**
 * Open a project wiki page, project file, or skills file in the workspace preview column.
 * Wiki paths may be returned from `wikiResolveLink` (with or without `wiki/` prefix).
 */
export function openWorkspaceContent(
    path: string,
    options?: WorkspaceContentOpenOptions,
): void {
    const normalized = (path || '').replace(/^\/+/, '');
    if (!normalized) return;

    if (normalized.startsWith('skills/')) {
        dispatchOpenFilePreview(normalized, 'skills');
        return;
    }

    if (
        normalized.startsWith('wiki/')
        || normalized.includes('wikigraph')
        || normalized.startsWith('__graph__')
    ) {
        dispatchWikiNavigate(normalized);
        return;
    }

    dispatchOpenFilePreview(normalized, options?.store ?? 'project');
}

/** After `wikiResolveLink`, open the resolved page in preview (chat home or wiki library shell). */
export function openWikiResolvedPage(resolvedPath: string): void {
    dispatchWikiNavigate(resolvedPath);
}

const URL_SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;

/**
 * Project-root-relative path from a markdown `href` (no `wiki/` page links).
 * `wiki/` is the on-disk folder but chat links use `wiki/{pageName}` for resolve, not this helper.
 */
export function normalizeProjectRelativePath(href: string): string | null {
    let path = (href || '').trim();
    if (!path || path.startsWith('#') || path.startsWith('//')) return null;
    if (URL_SCHEME_RE.test(path)) return null;
    if (path.startsWith('wiki/')) return null;
    if (path.startsWith('file/')) path = path.slice('file/'.length);
    path = path.replace(/^\/+/, '').replace(/^\.\//, '');
    if (!path || path.includes('..')) return null;
    return path;
}

/**
 * `wiki/预训练范式` → page title resolve. `wiki/concepts/foo.md` → project file under `wiki/`.
 */
export function isWikiFilesystemHref(href: string): boolean {
    const decoded = tryDecodeUri(href);
    if (!decoded.startsWith('wiki/')) return false;
    const suffix = decoded.slice('wiki/'.length);
    if (!suffix) return false;
    if (suffix.includes('/')) return true;
    if (/\.(md|markdown|wikigraph)$/i.test(suffix)) return true;
    if (suffix.startsWith('__graph__')) return true;
    return false;
}

function tryDecodeUri(href: string): string {
    try {
        return decodeURIComponent(href || '');
    } catch {
        return href || '';
    }
}

export function isPassThroughChatContentHref(href: string): boolean {
    let decoded = href || '';
    try {
        decoded = decodeURIComponent(decoded);
    } catch {
        /* keep raw */
    }
    if (decoded.startsWith('wiki/')) return true;
    return normalizeProjectRelativePath(decoded) !== null;
}