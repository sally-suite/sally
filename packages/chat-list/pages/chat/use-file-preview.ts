import { useCallback, useEffect, useRef, useState } from 'react';
import type { PreviewFile } from 'chat-list/components/file-preview/types';
import type { IFileService } from 'chat-list/service/file';

/** Office 二进制格式 → MIME 类型（pptx/xlsx/doc 等不能按文本读取，必须 readBlob） */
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

/** Survives ChatWorkspace remount when toggling /files ↔ chat home. */
export const WORKSPACE_PREVIEW_PATH_KEY = 'sally-workspace-preview-path';

export function getPersistedPreviewPath(): string | null {
    if (typeof window === 'undefined') return null;
    return sessionStorage.getItem(WORKSPACE_PREVIEW_PATH_KEY);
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

export interface UseFilePreviewOptions {
    /** Resolve the file service to read from. Called lazily on each preview open. */
    resolveService: () => IFileService | null | undefined;
    /**
     * Optional callback fired right before a file is loaded.
     * Use it to update the chat data context (e.g. add the file to context).
     */
    onFileSelected?: (path: string) => void;
}

export interface UseFilePreviewResult {
    previewFile: PreviewFile | null;
    previewLoadingPath: string | null;
    /** Load a file for preview. Falls back to a placeholder on read errors. */
    openPreview: (path: string) => Promise<void>;
    /** Clear the preview and revoke any active blob URL. */
    closePreview: () => void;
    /** Save edited content back through the same service used for reading. */
    savePreviewFile: (payload: { path: string; content: string }) => Promise<void>;
    /** 预览内刚保存的文件：短时间内忽略 file watcher 的全量重载 */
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
export function useFilePreview({ resolveService, onFileSelected }: UseFilePreviewOptions): UseFilePreviewResult {
    const [previewFile, setPreviewFile] = useState<PreviewFile | null>(null);
    const [previewLoadingPath, setPreviewLoadingPath] = useState<string | null>(null);
    const previewBlobUrlRef = useRef<string | null>(null);
    /** path → 静音截止时间（自己保存触发的 watcher 不必重载预览） */
    const previewSaveMuteUntilRef = useRef<Map<string, number>>(new Map());

    const revokePreviewBlobUrl = useCallback(() => {
        if (previewBlobUrlRef.current) {
            URL.revokeObjectURL(previewBlobUrlRef.current);
            previewBlobUrlRef.current = null;
        }
    }, []);

    const loadPreviewFile = useCallback(async (path: string) => {
        // Wiki 知识图谱虚拟预览：不对应真实文件，直接设置虚拟预览项
        if (path.split('?')[0].endsWith('.wikigraph')) {
            revokePreviewBlobUrl();
            setPreviewFile({
                name: 'knowledge-graph.wikigraph',
                path,
                content: '',
            });
            return;
        }

        const service = resolveService();
        if (!service) return;

        onFileSelected?.(path);
        revokePreviewBlobUrl();

        const cleanPath = path.split('?')[0];
        const name = cleanPath.split('/').pop() || cleanPath;
        const ext = name.split('.').pop()?.toLowerCase() || '';

        // PDF: read as base64 and create blob URL with correct MIME type for <iframe> preview
        if (ext === 'pdf') {
            try {
                const base64 = await service.readText(path, { encoding: 'base64' });
                const blobUrl = URL.createObjectURL(base64ToBlob(base64, 'application/pdf'));
                previewBlobUrlRef.current = blobUrl;
                setPreviewFile({ name, path, content: '', blobUrl, mimeType: 'application/pdf' });
            } catch {
                setPreviewFile({ name, path, content: `> ⚠️ Preview not available\n\nFailed to load PDF file.\n\n\`${name}\`` });
            }
            return;
        }

        // Image files
        const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'];
        if (imageExts.includes(ext)) {
            try {
                const base64 = await service.readText(path, { encoding: 'base64' });
                const mimeMap: Record<string, string> = {
                    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
                    gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp',
                    svg: 'image/svg+xml', ico: 'image/x-icon',
                };
                const mimeType = mimeMap[ext] || 'image/png';
                const blobUrl = URL.createObjectURL(base64ToBlob(base64, mimeType));
                previewBlobUrlRef.current = blobUrl;
                setPreviewFile({ name, path, content: '', blobUrl, mimeType });
            } catch {
                setPreviewFile({ name, path, content: `> ⚠️ Preview not available\n\nFailed to load image file.\n\n\`${name}\`` });
            }
            return;
        }

        // Word files
        if (ext === 'docx') {
            try {
                const blob = await service.readBlob(path);
                const mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
                const docxBlob = new Blob([blob], { type: mimeType });
                const blobUrl = URL.createObjectURL(docxBlob);
                previewBlobUrlRef.current = blobUrl;
                setPreviewFile({ name, path, content: '', blobUrl, mimeType });
            } catch (err) {
                console.error('Failed to read docx blob:', err);
                setPreviewFile({ name, path, content: `> ⚠️ Preview not available\n\nFailed to load Word file.\n\n\`${name}\`` });
            }
            return;
        }

        // Office 二进制文件（ppt/pptx/xls/xlsx/doc 等）
        if (OFFICE_MIME_MAP[ext]) {
            try {
                const officePreview = await readOfficePreviewFile(service, path, name, ext);
                previewBlobUrlRef.current = officePreview.blobUrl;
                setPreviewFile(officePreview);
            } catch (err) {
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
            const content = await service.readText(path);
            setPreviewFile({ name, path, content });
        } catch (error: any) {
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
    }, [resolveService, onFileSelected, revokePreviewBlobUrl]);

    const openPreview = useCallback(async (path: string) => {
        if (typeof window !== 'undefined') {
            sessionStorage.setItem(WORKSPACE_PREVIEW_PATH_KEY, path);
        }
        setPreviewLoadingPath(path);
        try {
            await loadPreviewFile(path);
        } finally {
            setPreviewLoadingPath((current) => (current === path ? null : current));
        }
    }, [loadPreviewFile]);

    const closePreview = useCallback(() => {
        if (typeof window !== 'undefined') {
            sessionStorage.removeItem(WORKSPACE_PREVIEW_PATH_KEY);
        }
        revokePreviewBlobUrl();
        setPreviewFile(null);
    }, [revokePreviewBlobUrl]);

    const restoredPreviewPathRef = useRef<string | null>(null);
    useEffect(() => {
        if (previewFile) return;
        const persisted = getPersistedPreviewPath();
        if (!persisted) {
            restoredPreviewPathRef.current = null;
            return;
        }
        if (restoredPreviewPathRef.current === persisted) return;
        restoredPreviewPathRef.current = persisted;
        void openPreview(persisted);
    }, [previewFile, openPreview]);

    // 保存复用读取时的 service：技能页写 ~/.Sally，项目页写当前项目
    const savePreviewFile = useCallback(async ({ path, content }: { path: string; content: string }) => {
        const service = resolveService();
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
