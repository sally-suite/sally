import React, { useMemo, useState, useCallback } from 'react';
import { X } from 'lucide-react';
import type { PreviewFile, FilePreviewPanelProps, FilePreviewRenderer } from './types';
import MarkdownRenderer, { MarkdownTitleBar } from './renderers/markdown-renderer';
import RawContentRenderer from './renderers/raw-content-renderer';
import WikiGraphPreview from './wiki-graph-preview';
import CodeRenderer from './renderers/code-renderer';
import PdfRenderer from './renderers/pdf-renderer';
import ImageRenderer from './renderers/image-renderer';
import DocxRenderer from './renderers/docx-renderer';

/**
 * 文件预览渲染器注册表
 * 
 * 未来新增文件类型只需在这里添加注册项 + 对应的渲染器组件
 */
const renderers: FilePreviewRenderer[] = [
    // Wiki 知识图谱虚拟预览（虚拟文件 knowledge-graph.wikigraph，不走文件读取）
    {
        extensions: ['.wikigraph'],
        component: WikiGraphPreview as unknown as React.ComponentType<{ file: PreviewFile; isEditing?: boolean }>,
    },
    // .md / .markdown 使用 Markdown 渲染器（支持编辑/预览切换）
    {
        extensions: ['.md', '.markdown'],
        component: MarkdownRenderer,
        titleBar: MarkdownTitleBar,
    },
    // PDF 使用 <iframe> 内嵌预览
    {
        extensions: ['.pdf'],
        component: PdfRenderer,
    },
    // Word 使用 docx-preview 预览
    {
        extensions: ['.docx'],
        component: DocxRenderer,
    },
    // 图片文件使用 ImageRenderer 预览（支持缩放、旋转）
    {
        extensions: ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.svg', '.ico'],
        component: ImageRenderer,
    },
    // 常见代码/配置文件使用 react-syntax-highlighter 语法高亮
    {
        extensions: [
            '.js', '.mjs', '.cjs', '.jsx',
            '.ts', '.tsx',
            '.css', '.scss', '.less',
            '.html', '.htm', '.xml', '.svg',
            '.json', '.yaml', '.yml', '.toml',
            '.py', '.java', '.c', '.cpp', '.h', '.hpp',
            '.cs', '.go', '.rs', '.rb', '.php',
            '.swift', '.kt', '.scala',
            '.sh', '.bash', '.zsh', '.ps1', '.bat',
            '.sql', '.vue', '.svelte',
            '.gradle', '.cmake', '.makefile',
            '.ini', '.cfg', '.conf',
        ],
        component: CodeRenderer,
    },
    // 其余文件使用 <pre> 标签显示原始内容（通用回退）
    {
        extensions: [],
        component: RawContentRenderer,
    },
];

/**
 * 根据文件名查找匹配的渲染器
 */
const findRenderer = (fileName: string): FilePreviewRenderer | undefined => {
    const lowerName = fileName.toLowerCase();
    // 先尝试精确匹配有明确扩展名的渲染器
    const matched = renderers.find(r =>
        r.extensions.length > 0 && r.extensions.some(ext => lowerName.endsWith(ext))
    );
    if (matched) return matched;
    // 回退到扩展名列表为空的通用渲染器（RawContentRenderer）
    return renderers.find(r => r.extensions.length === 0);
};

/**
 * FilePreview - 文件预览面板主组件
 * 
 * 根据文件类型自动选择对应的渲染器
 * 宽度由外层 Panel（chat-workspace）的 PanelResizeHandle 控制。
 * 未来扩展只需扩展 renderers 注册表和对应的渲染器组件
 */
const FilePreview: React.FC<FilePreviewPanelProps> = ({ file, onClose, onOpenInEditor }) => {
    const renderer = useMemo(() => {
        if (!file) return undefined;
        return findRenderer(file.name);
    }, [file]);

    // 编辑模式状态（由主组件管理，通过 props 传递给标题栏和渲染器）
    const [isEditing, setIsEditing] = useState(false);
    const handleToggleEdit = useCallback(() => {
        setIsEditing((prev) => !prev);
    }, []);

    if (!file) return null;

    const PreviewComponent = renderer?.component ?? RawContentRenderer;
    const TitleBarComponent = renderer?.titleBar;

    return (
        <div className="h-full w-full min-w-0 flex flex-col bg-white dark:bg-card">
                {/* 标题栏：优先使用渲染器自定义的，否则使用默认 */}
                {TitleBarComponent ? (
                    <TitleBarComponent
                        file={file}
                        onClose={onClose}
                        isEditing={isEditing}
                        onToggleEdit={handleToggleEdit}
                    />
                ) : (
                    <div className="flex items-center justify-between h-8 px-3 border-b border-gray-200 dark:border-border shrink-0" style={{ WebkitAppRegion: 'drag' as any }}>
                        <span className="text-sm font-medium text-gray-700 dark:text-foreground truncate">
                            {file.name}
                        </span>
                        <div className="flex items-center gap-0.5 shrink-0">
                            {onOpenInEditor && (
                                <button
                                    type="button"
                                    onClick={() => onOpenInEditor(file)}
                                    style={{ WebkitAppRegion: 'no-drag' as any }}
                                    className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400 hover:text-primary shrink-0"
                                    title="在 OnlyOffice 中编辑"
                                >
                                    <span className="sr-only">Edit</span>
                                    ✎
                                </button>
                            )}
                            <button
                                onClick={onClose}
                                style={{ WebkitAppRegion: 'no-drag' as any }}
                                className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400 hover:text-gray-600 dark:hover:text-foreground shrink-0"
                                title="关闭预览"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                    </div>
                )}
                {/* 预览内容 */}
            <div className="flex-1 overflow-hidden">
                <PreviewComponent file={file} isEditing={isEditing} />
            </div>
        </div>
    );
};

export default FilePreview;
export type { PreviewFile, FilePreviewPanelProps, FilePreviewRenderer };