import React, { useMemo, useState, useCallback } from 'react';
import { X } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import type { PreviewFile, FilePreviewPanelProps, FilePreviewRenderer } from './types';
import MarkdownRenderer from './renderers/markdown-renderer';

const PANEL_MIN_WIDTH = 350;
const PANEL_MAX_WIDTH = 850;
const STORAGE_KEY = 'sally-file-preview-width';

/**
 * 文件预览渲染器注册表
 * 
 * 未来新增文件类型只需在这里添加注册项 + 对应的渲染器组件
 */
const renderers: FilePreviewRenderer[] = [
    {
        extensions: ['.md', '.markdown', '.txt', '.json', '.xml', '.yaml', '.yml', '.toml', '.ini', '.cfg', '.conf'],
        component: MarkdownRenderer,
    },
    // 未来扩展示例：
    // { extensions: ['.png', '.jpg', '.jpeg', '.gif'], component: ImageRenderer },
    // { extensions: ['.pdf'], component: PdfRenderer },
    // { extensions: ['.ts', '.tsx', '.js', '.jsx', '.css', '.json'], component: CodeRenderer },
];

/**
 * 根据文件名查找匹配的渲染器
 */
const findRenderer = (fileName: string): FilePreviewRenderer | undefined => {
    const lowerName = fileName.toLowerCase();
    return renderers.find(r =>
        r.extensions.some(ext => lowerName.endsWith(ext))
    );
};

/**
 * FilePreview - 文件预览面板主组件
 * 
 * 根据文件类型自动选择对应的渲染器
 * 支持左侧边缘拖拽调整宽度（类似 ProjectFilesSidebar）
 * 未来扩展只需扩展 renderers 注册表和对应的渲染器组件
 */
const FilePreview: React.FC<FilePreviewPanelProps> = ({ file, onClose }) => {
    const renderer = useMemo(() => {
        if (!file) return undefined;
        return findRenderer(file.name);
    }, [file]);

    const [panelWidth, setPanelWidth] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem(STORAGE_KEY);
            return saved ? parseInt(saved, 10) : 650;
        }
        return 650;
    });
    const [isDragging, setIsDragging] = useState(false);

    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        setIsDragging(true);
        const startX = e.clientX;
        const startWidth = panelWidth;

        const handleMouseMove = (moveEvent: MouseEvent) => {
            // Right-edge drag: moving right expands, moving left shrinks
            const newWidth = Math.max(PANEL_MIN_WIDTH, Math.min(PANEL_MAX_WIDTH, startWidth + (moveEvent.clientX - startX)));
            setPanelWidth(newWidth);
            localStorage.setItem(STORAGE_KEY, String(newWidth));
        };

        const handleMouseUp = () => {
            setIsDragging(false);
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
    }, [panelWidth]);

    if (!file) return null;

    const PreviewComponent = renderer?.component;

    return (
        <div
            className={cn(
                'h-full flex-shrink-0 relative border-r border-gray-200 dark:border-slate-800',
                !isDragging && 'transition-[width] duration-200'
            )}
            style={{ width: `${panelWidth}px` }}
        >
            {/* Right resize handle */}
            <div
                onMouseDown={handleMouseDown}
                className="absolute top-0 -right-px w-1.5 h-full cursor-col-resize hover:bg-primary/40 active:bg-primary transition-colors z-30"
            />

            <div className="flex flex-col h-full bg-white dark:bg-slate-950">
                {/* 标题栏 */}
                <div className="flex items-center justify-between h-8 px-3 border-b border-gray-200 dark:border-slate-800 shrink-0" style={{ WebkitAppRegion: 'drag' as any }}>
                    <span className="text-sm font-medium text-gray-700 dark:text-slate-300 truncate">
                        {file.name}
                    </span>
                    <button
                        onClick={onClose}
                        style={{ WebkitAppRegion: 'no-drag' as any }}
                        className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-gray-600 dark:hover:text-slate-300 shrink-0"
                        title="关闭预览"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
                {/* 预览内容 */}
                <div className="flex-1 overflow-hidden">
                    {PreviewComponent ? (
                        <PreviewComponent file={file} />
                    ) : (
                        <div className="flex items-center justify-center h-full text-gray-400 dark:text-slate-500 text-sm">
                            不支持此文件类型的预览
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default FilePreview;
export type { PreviewFile, FilePreviewPanelProps, FilePreviewRenderer };