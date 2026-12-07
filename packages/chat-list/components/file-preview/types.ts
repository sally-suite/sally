/** File preview component types */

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
