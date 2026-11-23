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
    component: React.ComponentType<{ file: PreviewFile; isEditing?: boolean }>;
    /** 可选的标题栏渲染器，如果提供则替换默认标题栏 */
    titleBar?: React.ComponentType<TitleBarProps>;
}

/** 标题栏 Props */
export interface TitleBarProps {
    /** 要预览的文件 */
    file: PreviewFile;
    /** 关闭预览回调 */
    onClose: () => void;
    /** 是否处于编辑模式（由主组件管理） */
    isEditing?: boolean;
    /** 切换编辑/预览模式回调 */
    onToggleEdit?: () => void;
}

/** 文件预览面板 Props */
export interface FilePreviewPanelProps {
    /** 要预览的文件，null 时不显示面板 */
    file: PreviewFile | null;
    /** 关闭预览回调 */
    onClose: () => void;
    /** 在 OnlyOffice 新页签中打开（企业版） */
    onOpenInEditor?: (file: PreviewFile) => void;
    /** 保存实现由调用方注入（决定写到哪个存储）；不传则文件不可保存 */
    onSaveFile?: (payload: { path: string; content: string }) => Promise<void>;
}
