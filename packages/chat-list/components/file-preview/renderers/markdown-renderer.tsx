import React, { useState, useCallback, useEffect } from 'react';
import { X, Eye, Pencil, FileText, Save } from 'lucide-react';
import MarkDown from 'chat-list/components/markdown';
import { getProjectFileService } from 'chat-list/service/file';
import type { PreviewFile, TitleBarProps } from '../types';

interface MarkdownRendererProps {
    file: PreviewFile;
    isEditing?: boolean;
}

/**
 * Module-level refs to bridge state between MarkdownTitleBar and MarkdownRenderer.
 * Both components live in the same module, so this avoids prop drilling.
 */
const editContentRef: { current: string } = { current: '' };
/** Callback set by MarkdownTitleBar to receive dirty state changes from MarkdownRenderer. */
const onDirtyChangeRef: { current: ((dirty: boolean) => void) | null } = { current: null };

/**
 * Markdown 标题栏组件
 * 包含文件名、保存按钮（编辑模式下显示，内容修改后高亮）、编辑/预览切换按钮、关闭按钮
 */
export const MarkdownTitleBar: React.FC<TitleBarProps> = ({
    file,
    onClose,
    isEditing,
    onToggleEdit,
}) => {
    const [isDirty, setIsDirty] = useState(false);

    // Register callback so MarkdownRenderer can notify us of dirty state changes
    useEffect(() => {
        onDirtyChangeRef.current = setIsDirty;
        return () => {
            onDirtyChangeRef.current = null;
        };
    }, []);

    const handleSave = useCallback(async () => {
        try {
            const service = getProjectFileService();
            if (!service) return;
            await service.writeText(file.path, editContentRef.current);
            // After save, mark as clean
            setIsDirty(false);
        } catch (err) {
            console.error('Failed to save file:', err);
        }
    }, [file.path]);

    return (
        <div
            className="flex items-center justify-between h-8 px-3 border-b border-gray-200 dark:border-border shrink-0"
            style={{ WebkitAppRegion: 'drag' as any }}
        >
            <span className="text-sm font-medium text-gray-700 dark:text-foreground truncate">
                {file.name}
            </span>
            <div className="flex items-center gap-0.5 shrink-0 ml-2">
                {isEditing && (
                    <button
                        onClick={handleSave}
                        style={{ WebkitAppRegion: 'no-drag' as any }}
                        className={`p-0.5 rounded transition-colors ${
                            isDirty
                                ? 'text-primary hover:bg-primary/10'
                                : 'text-gray-400 hover:text-gray-600 dark:hover:text-foreground hover:bg-gray-200 dark:hover:bg-accent'
                        }`}
                        title={isDirty ? 'Save changes' : 'No changes'}
                    >
                        <Save className="h-4 w-4" />
                    </button>
                )}
                <button
                    onClick={onToggleEdit}
                    style={{ WebkitAppRegion: 'no-drag' as any }}
                    className={`p-0.5 rounded transition-colors ${
                        isEditing
                            ? 'bg-primary/10 text-primary hover:bg-primary/20'
                            : 'hover:bg-gray-200 dark:hover:bg-accent text-gray-400 hover:text-gray-600 dark:hover:text-foreground'
                    }`}
                    title={isEditing ? 'Close preview' : 'Open preview'}
                >
                    {isEditing ? <Eye className="h-4 w-4" /> : <Pencil className="h-[12px] w-[12px] m-[2px]" />}
                </button>
                <button
                    onClick={onClose}
                    style={{ WebkitAppRegion: 'no-drag' as any }}
                    className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400 hover:text-gray-600 dark:hover:text-foreground"
                    title="Close preview"
                >
                    <X className="h-4 w-4" />
                </button>
            </div>
        </div>
    );
};

/**
 * Markdown 文件预览渲染器
 * 使用 MarkDown 组件渲染 Markdown 内容
 * 支持编辑模式：在 textarea 和预览之间切换
 */
const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ file, isEditing }) => {
    const [editContent, setEditContent] = useState(file.content || '');

    // Keep module-level ref in sync so MarkdownTitleBar can access it on save
    editContentRef.current = editContent;

    const handleChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const newContent = e.target.value;
        setEditContent(newContent);
        // Notify title bar of dirty state
        onDirtyChangeRef.current?.(newContent !== file.content);
    }, [file.content]);

    const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        // Ctrl+S (Windows/Linux) or Cmd+S (Mac) to save
        if ((e.ctrlKey || e.metaKey) && e.key === 's') {
            e.preventDefault();
            const service = getProjectFileService();
            if (!service) return;
            service.writeText(file.path, editContentRef.current)
                .then(() => {
                    onDirtyChangeRef.current?.(false);
                })
                .catch((err) => {
                    console.error('Failed to save file via keyboard shortcut:', err);
                });
        }
    }, [file.path]);

    if (!file.content) {
        return (
            <div className="flex items-center justify-center h-full text-gray-400 dark:text-muted-foreground text-sm">
                No content 
            </div>
        );
    }

    // 编辑模式：显示 textarea
    if (isEditing) {
        return (
            <div className="h-full flex flex-col overflow-auto p-4 dark:bg-[#1e1e1e] bg-[#f3f4f6] ">
                <textarea
                    className="flex-1 w-full p-4 bg-white dark:bg-[#1e1e1e] text-sm text-gray-800 dark:text-foreground font-mono leading-relaxed border-0 outline-none resize-none focus:ring-0"
                    value={editContent}
                    onChange={handleChange}
                    onKeyDown={handleKeyDown}
                    placeholder="编辑 Markdown 内容..."
                    spellCheck={false}
                />
                <div className="flex items-center justify-between px-4 py-1.5 border-t border-gray-200 dark:border-border bg-gray-50 dark:bg-[#252526] shrink-0">
                    <span className="text-xs text-gray-400 dark:text-muted-foreground">
                        <FileText className="h-3 w-3 inline mr-1" />
                        Markdown
                    </span>
                    <span className="text-xs text-gray-400 dark:text-muted-foreground">
                        {editContent.length}
                    </span>
                </div>
            </div>
        );
    }

    // 预览模式
    return (
        <div className="h-full overflow-auto p-4 dark:bg-[#1e1e1e] bg-[#f3f4f6] ">
            <MarkDown className="h-auto bg-white dark:bg-[#1e1e1e] p-4 shadow-lg" copyContentBtn={false}>
                {file.content}
            </MarkDown>
        </div>
    );
};

export default MarkdownRenderer;