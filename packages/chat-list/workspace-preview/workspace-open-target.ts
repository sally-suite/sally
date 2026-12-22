import type { PreviewStoreKind } from 'chat-list/pages/chat/use-file-preview';
import type { PreviewDocAnchor } from 'chat-list/components/file-preview/types';
import {
    clearPendingPreviewAnchor,
    setPendingPreviewAnchor,
} from 'chat-list/workspace-preview/preview-anchor';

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

export function dispatchOpenFilePreview(
    path: string,
    store: PreviewStoreKind = 'project',
    anchor?: PreviewDocAnchor | null,
): void {
    if (typeof window === 'undefined') return;
    const normalized = (path || '').replace(/^\/+/, '');
    if (!normalized) return;
    // Park the anchor in the module-level store: the preview panel (including the "file already open" reuse path) subscribes and claims it.
    if (anchor) {
        setPendingPreviewAnchor(normalized, anchor);
    } else {
        clearPendingPreviewAnchor();
    }
    window.dispatchEvent(
        new CustomEvent(OPEN_FILE_PREVIEW_EVENT, { detail: { path: normalized, store } }),
    );
}

export type WorkspaceContentOpenOptions = {
    store?: PreviewStoreKind;
    /** In-document navigation anchor (`#p=12` / `#q=...` / `#c=...`). */
    anchor?: PreviewDocAnchor | null;
};

/**
 * Split the doc anchor out of an href: `paper.pdf#p=12&q=...` → `{ path: 'paper.pdf', anchor: {...} }`.
 * Supported fragment params: `p` / `page`, `q` / `quote`, `c` / `comment`.
 */
export function parseDocHref(href: string): { path: string; anchor: PreviewDocAnchor | null } {
    const raw = (href || '').trim();
    const hashIndex = raw.indexOf('#');
    if (hashIndex < 0) return { path: raw, anchor: null };

    const path = raw.slice(0, hashIndex);
    const params = new URLSearchParams(raw.slice(hashIndex + 1));
    const anchor: PreviewDocAnchor = {};

    const pageRaw = params.get('p') ?? params.get('page');
    const page = pageRaw ? parseInt(pageRaw, 10) : NaN;
    if (Number.isFinite(page) && page > 0) anchor.page = page;

    const quote = params.get('q') ?? params.get('quote');
    if (quote && quote.trim()) anchor.quote = quote.trim();

    const commentId = params.get('c') ?? params.get('comment');
    if (commentId && commentId.trim()) anchor.commentId = commentId.trim();

    return Object.keys(anchor).length > 0 ? { path, anchor } : { path, anchor: null };
}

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
        dispatchOpenFilePreview(normalized, 'skills', options?.anchor);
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

    dispatchOpenFilePreview(normalized, options?.store ?? 'project', options?.anchor);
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
    // Anchor fragments (`#p=12` etc.) are not part of the file path; parseDocHref consumes them separately.
    let path = (href || '').trim().split('#')[0];
    if (!path || path.startsWith('#') || path.startsWith('//')) return null;
    if (URL_SCHEME_RE.test(path)) return null;
    if (path.startsWith('wiki/')) return null;
    // Doc-internal anchors, not file paths: `@stable-id`, `§ref`, `T1-R2-C3`, `!Sheet!A1`.
    if (/^@[\w-]+$/.test(path) || path.startsWith('§') || path.startsWith('!') || /^T\d+/.test(path)) return null;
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