import { useCallback, useEffect, useRef, useState } from 'react';
import type { PreviewFile } from 'chat-list/components/file-preview/types';
import type { IFileService } from 'chat-list/service/file';
import { fetchDesktopFileBlob, getDesktopFilePreviewUrl } from 'chat-list/service/relay-scope';

/** Office binary extensions to MIME types (must use readBlob, not readText). */
const OFFICE_MIME_MAP: Record<string, string> = {
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    pptm: 'application/vnd.ms-powerpoint.presentation.macroEnabled.12',
    pps: 'application/vnd.ms-powerpoint',
    ppsx: 'application/vnd.openxmlformats-officedocument.presentationml.slideshow',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12',
    doc: 'application/msword',
    docm: 'application/vnd.ms-word.document.macroEnabled.12',
};

/** Which file store backs a previewed path: the current project's workspace
 * (project file API, projectId-scoped) or the ~/.Sally skills directory
 * (sally-file API, no projectId). Passed explicitly by preview callers so the
 * resolver does not have to guess from "skills/..." shaped paths. */
export type PreviewStoreKind = 'project' | 'skills';

/** Survives ChatWorkspace remount when toggling /files ↔ chat home. */
export const WORKSPACE_PREVIEW_PATH_KEY = 'sally-workspace-preview-path';

export function getPersistedPreviewPath(): string | null {
    if (typeof window === 'undefined') return null;
    return sessionStorage.getItem(WORKSPACE_PREVIEW_PATH_KEY);
}

export const WORKSPACE_PREVIEW_STORE_KEY = 'sally-workspace-preview-store';

/** Store kind persisted alongside the preview path (null for legacy sessions). */
export function getPersistedPreviewStore(): PreviewStoreKind | null {
    if (typeof window === 'undefined') return null;
    const value = sessionStorage.getItem(WORKSPACE_PREVIEW_STORE_KEY);
    return value === 'skills' || value === 'project' ? value : null;
}

const readOfficePreviewFile = async (
    service: IFileService,
    path: string,
    name: string,
    ext: string
): Promise<PreviewFile> => {
    const mimeType = OFFICE_MIME_MAP[ext] || 'application/octet-stream';
    const blob = await service.readBlob(path);
    const typedBlob = new Blob([blob], { type: mimeType });
    const blobUrl = URL.createObjectURL(typedBlob);
    return { name, path, content: '', blobUrl, mimeType };
};

const base64ToBlob = (base64: string, mimeType: string): Blob => {
    const binaryStr = atob(base64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
};

const blobToBase64 = async (blob: Blob): Promise<string> => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    // Chunk to avoid call-stack overflow from String.fromCharCode(...hugeArray)
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
        bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
    }
    return btoa(bin);
};

/**
 * Desktop (relay) projects: route readText/readBlob through cloud transit instead of the relay WS.
 * File bytes must not travel on the exec control channel (see docs 6.5 / 8.1); only these two
 * methods are proxied; other calls pass through to the original service.
 */
function withTransitReads(
    service: IFileService,
    project: { deviceId: string; id: number },
): IFileService {
    const cache = new Map<string, Promise<Blob>>();
    const load = (p: string): Promise<Blob> => {
        const key = p.split('?')[0];
        let task = cache.get(key);
        if (!task) {
            task = fetchDesktopFileBlob(project, key).then((r) => r.blob);
            task.catch(() => cache.delete(key));
            cache.set(key, task);
        }
        return task;
    };
    return new Proxy(service, {
        get(target, prop, receiver) {
            if (prop === 'readBlob') return (p: string) => load(p);
            if (prop === 'getContentUrl') {
                return async (p: string) => (await getDesktopFilePreviewUrl(project, p.split('?')[0])).url;
            }
            if (prop === 'readText') {
                return async (p: string, opts?: { encoding?: string }) => {
                    const blob = await load(p);
                    return opts?.encoding === 'base64' ? await blobToBase64(blob) : await blob.text();
                };
            }
            const value = Reflect.get(target, prop, receiver);
            return typeof value === 'function' ? value.bind(target) : value;
        },
    });
}

export interface OpenPreviewOptions {
    store?: PreviewStoreKind;
    /** When false, do not write WORKSPACE_PREVIEW_* session keys (plugin-owned previews). */
    persistSession?: boolean;
}

export interface UseFilePreviewOptions {
    /** Resolve the file service to read from. Called lazily on each preview open
     * / save with the clean path and the explicit store kind (when known); may
     * return a promise (e.g. when the resolver probes the backend to
     * disambiguate legacy paths without a store kind). */
    resolveService: (path: string, store?: PreviewStoreKind) => IFileService | null | undefined | Promise<IFileService | null | undefined>;
    /** Current project (backend/deviceId); desktop previews use cloud transit when set. */
    resolveProject?: () => { backend?: string; deviceId?: string; id: number } | null | undefined;
    /** Restore last preview path from sessionStorage when previewFile is empty. */
    restoreSessionPreview?: boolean;
    /** When set, only restore when persisted store matches (legacy null counts as project). */
    restoreSessionStore?: PreviewStoreKind;
    /**
     * Optional callback fired right before a file is loaded.
     * Use it to update the chat data context (e.g. add the file to context).
     */
    onFileSelected?: (path: string) => void;
}

export interface UseFilePreviewResult {
    previewFile: PreviewFile | null;
    previewLoadingPath: string | null;
    /** Load a file for preview. Falls back to a placeholder on read errors.
     * `store` explicitly names the backing file store; omit it to let the
     * resolver disambiguate. */
    openPreview: (path: string, opts?: OpenPreviewOptions) => Promise<void>;
    /** Clear the preview and revoke any active blob URL. */
    closePreview: () => void;
    /** Save edited content back through the same service used for reading. */
    savePreviewFile: (payload: { path: string; content: string }) => Promise<void>;
    /** Ignore file-watcher reload briefly after an in-preview save. */
    shouldIgnorePreviewWatcher: (path: string) => boolean;
}

/**
 * Shared file-preview loading logic.
 *
 * Extracted from chat-page so that the project-files workspace, skills workspace
 * and chat workspace can all preview files through the same code path. The only
 * variable is *which* file service backs the preview (project files vs skills),
 * supplied via `resolveService`.
 */
function persistedStoreMatchesFilter(
    filter: PreviewStoreKind | undefined,
    persisted: PreviewStoreKind | null,
): boolean {
    if (!filter) return true;
    if (filter === 'project') return persisted === 'project' || persisted === null;
    return persisted === filter;
}

export function useFilePreview({
    resolveService,
    resolveProject,
    onFileSelected,
    restoreSessionPreview = true,
    restoreSessionStore,
}: UseFilePreviewOptions): UseFilePreviewResult {
    const [previewFile, setPreviewFile] = useState<PreviewFile | null>(null);
    const [previewLoadingPath, setPreviewLoadingPath] = useState<string | null>(null);
    const previewBlobUrlRef = useRef<string | null>(null);
    /** Monotonic id of the latest load; stale async results must not overwrite previewFile */
    const loadSeqRef = useRef(0);
    /** In-flight openPreview tasks keyed by path, for duplicate-click dedup */
    const inflightRef = useRef<Map<string, Promise<void>>>(new Map());
    /** Store kind of the last successful resolve, reused when saving */
    const lastStoreRef = useRef<PreviewStoreKind | undefined>(undefined);
    /** path → mute-until timestamp for self-triggered watcher events */
    const previewSaveMuteUntilRef = useRef<Map<string, number>>(new Map());

    const revokePreviewBlobUrl = useCallback(() => {
        if (previewBlobUrlRef.current) {
            URL.revokeObjectURL(previewBlobUrlRef.current);
            previewBlobUrlRef.current = null;
        }
    }, []);

    const loadPreviewFile = useCallback(async (path: string, store?: PreviewStoreKind) => {
        const seq = ++loadSeqRef.current;
        const isStale = () => seq !== loadSeqRef.current;

        // Virtual wiki graph preview (no backing file on disk)
        if (path.split('?')[0].endsWith('.wikigraph')) {
            revokePreviewBlobUrl();
            setPreviewFile({
                name: 'knowledge-graph.wikigraph',
                path,
                content: '',
            });
            return;
        }

        const cleanPath = path.split('?')[0];
        const service = await resolveService(cleanPath, store);
        lastStoreRef.current = store;
        if (!service) {
            setPreviewFile({
                name: cleanPath.split('/').pop() || cleanPath,
                path,
                content: `> ⚠️ Preview not available\n\nNo file service is available for \`${cleanPath}\`.`,
            });
            return;
        }

        // Desktop project: read via cloud transit — but only project files.
        // Skills live in ~/.Sally on the owning server and must never be
        // fetched from the relay device's project sandbox.
        const project = resolveProject?.();
        const reader = (project?.backend === 'desktop' && project.deviceId && store !== 'skills')
            ? withTransitReads(service, { deviceId: project.deviceId, id: project.id })
            : service;

        onFileSelected?.(path);
        revokePreviewBlobUrl();

        const name = cleanPath.split('/').pop() || cleanPath;
        const ext = name.split('.').pop()?.toLowerCase() || '';

        // URL-first binary preview: hand the content URL straight to the viewer
        // (stream + browser cache, no base64 or client-side byte copies). The
        // mtime version param forces a reload after watcher changes; unchanged
        // files hit the browser cache / 304. Returns false → caller falls back
        // to the blob path (services without URL backing, e.g. IndexedDB/WPS).
        const tryUrlPreview = async (mimeType: string): Promise<boolean> => {
            if (!reader.getContentUrl) return false;
            try {
                let version = '';
                try {
                    const meta = await service.stat(cleanPath);
                    if (meta?.lastModified) version = String(Math.round(meta.lastModified));
                } catch { /* stat is best-effort; the URL still loads without a version */ }
                const url = await reader.getContentUrl(cleanPath);
                if (isStale()) return true;
                if (!url) return false;
                setPreviewFile({
                    name,
                    path,
                    content: '',
                    url: version ? `${url}${url.includes('?') ? '&' : '?'}v=${version}` : url,
                    mimeType,
                });
                return true;
            } catch {
                return false;
            }
        };

        // PDF: read as base64 and create blob URL with correct MIME type for <iframe> preview
        if (ext === 'pdf') {
            if (await tryUrlPreview('application/pdf')) return;
            try {
                const base64 = await reader.readText(path, { encoding: 'base64' });
                if (isStale()) return;
                const blobUrl = URL.createObjectURL(base64ToBlob(base64, 'application/pdf'));
                previewBlobUrlRef.current = blobUrl;
                setPreviewFile({ name, path, content: '', blobUrl, mimeType: 'application/pdf' });
            } catch {
                if (isStale()) return;
                setPreviewFile({ name, path, content: `> ⚠️ Preview not available\n\nFailed to load PDF file.\n\n\`${name}\`` });
            }
            return;
        }

        // Image files
        const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'];
        if (imageExts.includes(ext)) {
            const mimeMap: Record<string, string> = {
                jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
                gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp',
                svg: 'image/svg+xml', ico: 'image/x-icon',
            };
            const mimeType = mimeMap[ext] || 'image/png';
            if (await tryUrlPreview(mimeType)) return;
            try {
                const base64 = await reader.readText(path, { encoding: 'base64' });
                if (isStale()) return;
                const blobUrl = URL.createObjectURL(base64ToBlob(base64, mimeType));
                previewBlobUrlRef.current = blobUrl;
                setPreviewFile({ name, path, content: '', blobUrl, mimeType });
            } catch {
                if (isStale()) return;
                setPreviewFile({ name, path, content: `> ⚠️ Preview not available\n\nFailed to load image file.\n\n\`${name}\`` });
            }
            return;
        }

        // Word files
        if (ext === 'docx') {
            if (await tryUrlPreview('application/vnd.openxmlformats-officedocument.wordprocessingml.document')) return;
            try {
                const blob = await reader.readBlob(path);
                if (isStale()) return;
                const mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
                const docxBlob = new Blob([blob], { type: mimeType });
                const blobUrl = URL.createObjectURL(docxBlob);
                previewBlobUrlRef.current = blobUrl;
                setPreviewFile({ name, path, content: '', blobUrl, mimeType });
            } catch (err) {
                if (isStale()) return;
                console.error('Failed to read docx blob:', err);
                setPreviewFile({ name, path, content: `> ⚠️ Preview not available\n\nFailed to load Word file.\n\n\`${name}\`` });
            }
            return;
        }

        // Office binaries (ppt/pptx/xls/xlsx/doc, etc.)
        if (OFFICE_MIME_MAP[ext]) {
            if (await tryUrlPreview(OFFICE_MIME_MAP[ext])) return;
            try {
                const officePreview = await readOfficePreviewFile(reader, path, name, ext);
                if (isStale()) {
                    URL.revokeObjectURL(officePreview.blobUrl);
                    return;
                }
                previewBlobUrlRef.current = officePreview.blobUrl;
                setPreviewFile(officePreview);
            } catch (err) {
                if (isStale()) return;
                console.error('Failed to read office blob:', err);
                setPreviewFile({ name, path, content: `> ⚠️ Preview not available\n\nFailed to load ${ext.toUpperCase()} file.\n\n\`${name}\`` });
            }
            return;
        }

        // Binary files that cannot be previewed as text
        const binaryExts = ['zip', 'rar', '7z', 'tar', 'gz'];
        if (binaryExts.includes(ext)) {
            setPreviewFile({
                name, path,
                content: `> ⚠️ Preview not available\n\nThis file type (${ext.toUpperCase()}) does not support text preview. You can open it with your system default application.\n\n\`${name}\``,
            });
            return;
        }

        // Video files: avoid downloading large files for preview
        const videoExts = ['mp4', 'avi', 'mov', 'mkv', 'flv', 'wmv', 'webm', 'm4v', 'mpg', 'mpeg', 'ts', '3gp', 'ogv'];
        if (videoExts.includes(ext)) {
            setPreviewFile({
                name, path,
                content: `> ⎈ Video preview not supported\n\nThis is a video file (${ext.toUpperCase()}). Preview is disabled to avoid downloading large files. You can open it with your system default application.\n\n\`${name}\``,
            });
            return;
        }

        // Large or unknown-format files: check size before attempting text read
        const MAX_TEXT_PREVIEW_SIZE = 2 * 1024 * 1024; // 2MB
        try {
            const meta = await service.stat(path);
            if (isStale()) return;
            if (meta?.size && meta.size > MAX_TEXT_PREVIEW_SIZE) {
                const sizeMB = (meta.size / (1024 * 1024)).toFixed(1);
                setPreviewFile({
                    name, path,
                    content: `> ⚠️ Preview not available\n\nThis file is too large (${sizeMB} MB) to preview. You can open it with your system default application.\n\n\`${name}\``,
                });
                return;
            }
        } catch {
            // stat failed — proceed to try readText anyway
        }

        try {
            const content = await reader.readText(path);
            if (isStale()) return;
            setPreviewFile({ name, path, content });
        } catch (error: any) {
            if (isStale()) return;
            const isNotFound = error?.message?.includes('ENOENT')
                || error?.statusCode === 404
                || error?.statusCode === 500;
            if (isNotFound) {
                setPreviewFile({ name, path, content: `> ⚠️ Page not found\n\n\`${path}\`` });
            } else {
                console.error('Failed to read file for preview:', error);
                setPreviewFile({
                    name, path,
                    content: `> ⚠️ Preview not available\n\nThis file type does not support text preview. You can open it with your system default application.\n\n\`${name}\``,
                });
            }
        }
    }, [resolveService, resolveProject, onFileSelected, revokePreviewBlobUrl]);

    const openPreview = useCallback(async (path: string, opts?: OpenPreviewOptions) => {
        const store = opts?.store;
        const cleanForSession = path.split('?')[0];
        const persistSession = opts?.persistSession !== false
            && !cleanForSession.replace(/^\/+/, '').startsWith('wiki/');
        if (persistSession && typeof window !== 'undefined') {
            sessionStorage.setItem(WORKSPACE_PREVIEW_PATH_KEY, path);
            if (store) sessionStorage.setItem(WORKSPACE_PREVIEW_STORE_KEY, store);
            else sessionStorage.removeItem(WORKSPACE_PREVIEW_STORE_KEY);
        }
        // Repeated clicks on the same file while a load is in flight reuse it,
        // so a slow network cannot pile up duplicate read requests.
        const existing = inflightRef.current.get(path);
        if (existing) return existing;

        setPreviewLoadingPath(path);
        const cleanPath = path.split('?')[0];
        const fileName = cleanPath.split('/').pop() || cleanPath;
        // Show the preview shell immediately; keep existing content when this
        // is just a refresh of the same path (file watcher reload).
        setPreviewFile((prev) => (
            prev && prev.path.split('?')[0] === cleanPath && !prev.loading
                ? prev
                : { name: fileName, path, content: '', loading: true }
        ));

        const task = (async () => {
            try {
                await loadPreviewFile(path, store);
            } finally {
                inflightRef.current.delete(path);
                setPreviewLoadingPath((current) => (current === path ? null : current));
            }
        })();
        inflightRef.current.set(path, task);
        return task;
    }, [loadPreviewFile]);

    const closePreview = useCallback(() => {
        loadSeqRef.current += 1;
        if (typeof window !== 'undefined') {
            sessionStorage.removeItem(WORKSPACE_PREVIEW_PATH_KEY);
            sessionStorage.removeItem(WORKSPACE_PREVIEW_STORE_KEY);
        }
        revokePreviewBlobUrl();
        setPreviewFile(null);
    }, [revokePreviewBlobUrl]);

    const restoredPreviewPathRef = useRef<string | null>(null);
    useEffect(() => {
        if (!restoreSessionPreview) return;
        if (previewFile) return;
        const persisted = getPersistedPreviewPath();
        if (!persisted) {
            restoredPreviewPathRef.current = null;
            return;
        }
        const persistedClean = persisted.split('?')[0].replace(/^\/+/, '');
        if (persistedClean.startsWith('wiki/')) {
            sessionStorage.removeItem(WORKSPACE_PREVIEW_PATH_KEY);
            sessionStorage.removeItem(WORKSPACE_PREVIEW_STORE_KEY);
            restoredPreviewPathRef.current = null;
            return;
        }
        const persistedStore = getPersistedPreviewStore();
        if (!persistedStoreMatchesFilter(restoreSessionStore, persistedStore)) {
            restoredPreviewPathRef.current = null;
            return;
        }
        if (restoredPreviewPathRef.current === persisted) return;
        restoredPreviewPathRef.current = persisted;
        void openPreview(persisted, {
            store: getPersistedPreviewStore() ?? undefined,
            persistSession: true,
        });
    }, [previewFile, openPreview, restoreSessionPreview, restoreSessionStore]);

    // Reuse the same service the read went through (skills → ~/.Sally, project → current project)
    const savePreviewFile = useCallback(async ({ path, content }: { path: string; content: string }) => {
        const service = await resolveService(path.split('?')[0], lastStoreRef.current);
        if (!service) throw new Error('No file service available');
        await service.writeText(path, content, { encoding: 'utf-8' });
        previewSaveMuteUntilRef.current.set(path, Date.now() + 12_000);
        setPreviewFile((prev) => {
            if (!prev) return prev;
            const prevPath = prev.path.split('?')[0];
            const savePath = path.split('?')[0];
            if (prevPath !== savePath) return prev;
            return { ...prev, content };
        });
    }, [resolveService]);

    const shouldIgnorePreviewWatcher = useCallback((path: string) => {
        const key = path.split('?')[0];
        const until = previewSaveMuteUntilRef.current.get(key);
        if (!until) return false;
        if (Date.now() > until) {
            previewSaveMuteUntilRef.current.delete(key);
            return false;
        }
        return true;
    }, []);

    return {
        previewFile,
        previewLoadingPath,
        openPreview,
        closePreview,
        savePreviewFile,
        shouldIgnorePreviewWatcher,
    };
}
