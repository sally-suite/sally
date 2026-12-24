import React, { useMemo, useState, useCallback } from 'react';
import { X } from 'lucide-react';
import type { PreviewFile, FilePreviewPanelProps, FilePreviewRenderer } from './types';
import PreviewLoading from './preview-loading';
import MarkdownRenderer, { MarkdownTitleBar } from './renderers/markdown-renderer';
import RawContentRenderer from './renderers/raw-content-renderer';
import WikiGraphPreview from './wiki-graph-preview';
import CodeRenderer from './renderers/code-renderer';
import PdfRenderer from './renderers/pdf-renderer';
import ImageRenderer from './renderers/image-renderer';
import DocxRenderer from './renderers/docx-renderer';

const renderers: FilePreviewRenderer[] = [
    {
        extensions: ['.wikigraph'],
        component: WikiGraphPreview as unknown as React.ComponentType<{ file: PreviewFile; isEditing?: boolean }>,
    },
    {
        extensions: ['.md', '.markdown'],
        component: MarkdownRenderer,
        titleBar: MarkdownTitleBar,
    },
    {
        extensions: ['.pdf'],
        component: PdfRenderer,
    },
    {
        extensions: ['.docx'],
        component: DocxRenderer,
    },
    {
        extensions: ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.svg', '.ico'],
        component: ImageRenderer,
    },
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
    {
        extensions: [],
        component: RawContentRenderer,
    },
];

const findRenderer = (fileName: string): FilePreviewRenderer | undefined => {
    const lowerName = fileName.toLowerCase();
    const matched = renderers.find(r =>
        r.extensions.length > 0 && r.extensions.some(ext => lowerName.endsWith(ext))
    );
    if (matched) return matched;
    return renderers.find(r => r.extensions.length === 0);
};

const FilePreview: React.FC<FilePreviewPanelProps> = ({ file, onClose, onOpenInEditor }) => {
    const renderer = useMemo(() => {
        if (!file) return undefined;
        return findRenderer(file.name);
    }, [file]);

    const [isEditing, setIsEditing] = useState(false);
    const handleToggleEdit = useCallback(() => {
        setIsEditing((prev) => !prev);
    }, []);

    if (!file) return null;

    // Content still loading (placeholder set by openPreview): show the panel
    // shell instantly so slow reads still give immediate visual feedback.
    if (file.loading) {
        return (
            <div className="h-full w-full min-w-0 bg-white dark:bg-card">
                <PreviewLoading name={file.name} onClose={onClose} />
            </div>
        );
    }

    const PreviewComponent = renderer?.component ?? RawContentRenderer;
    const TitleBarComponent = renderer?.titleBar;

    return (
        <div className="h-full w-full min-w-0 flex flex-col bg-white dark:bg-card" data-selection-toolbar="">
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
            <div className="flex-1 overflow-hidden">
                <PreviewComponent file={file} isEditing={isEditing} />
            </div>
        </div>
    );
};

export default FilePreview;
export type { PreviewFile, FilePreviewPanelProps, FilePreviewRenderer };
