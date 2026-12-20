import type { PreviewDocAnchor } from 'chat-list/components/file-preview/types';

/**
 * Pending preview anchor (module-level singleton).
 *
 * Clicking a file link dispatches `open_file_preview` to open the file; the anchor
 * travels through here and the preview panel claims it by path once mounted/ready.
 * Kept at module level instead of the event detail so "clicking another anchor while
 * the same file is already open" still works (openPreview reuses the existing preview
 * state and skips the open flow in that case).
 */

export interface PendingPreviewAnchor {
    /** Normalized project-relative path (no leading `/`, no query / fragment). */
    path: string;
    anchor: PreviewDocAnchor;
    /** Auto-incremented seq: lets the panel tell repeated clicks on the same anchor apart. */
    seq: number;
}

let pending: PendingPreviewAnchor | null = null;
let seq = 0;

const listeners = new Set<(value: PendingPreviewAnchor | null) => void>();

/** Canonical form for path comparison: strip query / fragment / leading slashes. */
export function normalizeAnchorPath(path: string): string {
    return (path || '').split('?')[0].split('#')[0].replace(/^\/+/, '');
}

export function setPendingPreviewAnchor(path: string, anchor: PreviewDocAnchor): void {
    const normalized = normalizeAnchorPath(path);
    if (!normalized) return;
    pending = { path: normalized, anchor, seq: ++seq };
    listeners.forEach((fn) => fn(pending));
}

export function clearPendingPreviewAnchor(): void {
    pending = null;
    listeners.forEach((fn) => fn(null));
}

/** Get the pending anchor for a path (omit the path to take whatever is pending). */
export function getPendingPreviewAnchor(path?: string): PendingPreviewAnchor | null {
    if (!pending) return null;
    if (!path) return pending;
    return pending.path === normalizeAnchorPath(path) ? pending : null;
}

export function subscribePreviewAnchor(
    listener: (value: PendingPreviewAnchor | null) => void,
): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
