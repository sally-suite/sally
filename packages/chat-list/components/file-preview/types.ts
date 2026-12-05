/** File preview component types */

export interface PreviewFile {
    name: string;
    path: string;
    content: string;
    /** blob URL for binary file preview (e.g. PDF), caller should revoke on close */
    blobUrl?: string;
    /** MIME type hint for blob preview */
    mimeType?: string;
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
