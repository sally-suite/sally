/** File preview component types */

/**
 * In-document navigation anchor: file links in messages may carry `#p=12` / `#q=...` / `#c=...`;
 * the preview panel jumps to the matching page and highlights the quote accordingly.
 */
export interface PreviewDocAnchor {
    /** Page number, 1-based (currently used for PDF). */
    page?: number;
    /** Text snippet to locate and highlight. */
    quote?: string;
    /** Comment id (used by the P1 annotation capability). */
    commentId?: string;
}

export interface PreviewFile {
    name: string;
    path: string;
    content: string;
    /** blob URL for binary file preview (e.g. PDF), caller should revoke on close */
    blobUrl?: string;
    /** Direct content URL (http/blob) the viewer loads itself; no client-side byte copies */
    url?: string;
    /** MIME type hint for blob preview */
    mimeType?: string;
    /** True while the file content is still being fetched (shows a loading placeholder) */
    loading?: boolean;
}

export interface FilePreviewRenderer {
    extensions: string[];
    component: React.ComponentType<{ file: PreviewFile; isEditing?: boolean }>;
    titleBar?: React.ComponentType<TitleBarProps>;
}

export interface TitleBarProps {
    file: PreviewFile;
    onClose: () => void;
    isEditing?: boolean;
    onToggleEdit?: () => void;
}

export interface FilePreviewPanelProps {
    file: PreviewFile | null;
    onClose: () => void;
    onOpenInEditor?: (file: PreviewFile) => void;
    onSaveFile?: (payload: { path: string; content: string }) => Promise<void>;
}
