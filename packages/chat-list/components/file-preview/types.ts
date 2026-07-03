/**
 * FilePreview - 文件预览组件类型定义
 * 
 * 支持未来扩展多种文件类型的预览渲染器
 */

/** 文件信息 */
export interface PreviewFile {
    name: string;
    path: string;
    content: string;
    /** blob URL for binary file preview (e.g. PDF), caller should revoke on close */
    blobUrl?: string;
    /** MIME type hint for blob preview */
    mimeType?: string;
}

/** 文件预览渲染器接口 - 未来新增文件类型只需实现此接口 */
export interface FilePreviewRenderer {
    /** 渲染器能处理的文件扩展名列表，如 ['.md', '.markdown'] */
    extensions: string[];
    /** 渲染器组件 */
    component: React.ComponentType<{ file: PreviewFile }>;
}

/** 文件预览面板 Props */
export interface FilePreviewPanelProps {
    /** 要预览的文件，null 时不显示面板 */
    file: PreviewFile | null;
    /** 关闭预览回调 */
    onClose: () => void;
}