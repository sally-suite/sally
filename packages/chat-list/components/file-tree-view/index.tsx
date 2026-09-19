import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Folder,
    FolderOpen,
    FileText,
    Image,
    Code,
    FileSpreadsheet,
    ChevronRight,
    Loader2,
    Trash2,
} from "lucide-react";
import { cn } from 'chat-list/lib/utils';
import { getProjectFileService, FileEntry, IFileService } from 'chat-list/service/file';

// ─── 辅助函数 ──────────────────────────────────────────────────

/** 格式化文件大小 */
function formatBytes(bytes?: number, decimals = 2): string {
    if (!bytes) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

/** 根据扩展名获取文件图标组件 */
function getFileIconComponent(filename: string): React.ComponentType<{ className?: string }> {
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'];
    const codeExts = ['js', 'ts', 'jsx', 'tsx', 'py', 'java', 'c', 'cpp', 'h', 'hpp', 'cs', 'go', 'rs', 'rb', 'php', 'swift', 'kt', 'scala', 'sh', 'bash', 'zsh', 'ps1', 'bat', 'sql', 'html', 'css', 'scss', 'less', 'vue', 'svelte', 'gradle', 'cmake', 'makefile'];
    const dataExts = ['json', 'xml', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf'];
    const excelExts = ['xls', 'xlsx', 'csv'];

    if (imageExts.includes(ext)) return Image;
    if (codeExts.includes(ext) || dataExts.includes(ext)) return Code;
    if (excelExts.includes(ext)) return FileSpreadsheet;
    return FileText;
}

// ─── 类型定义 ──────────────────────────────────────────────────

export interface FileTreeItem {
    entry: FileEntry;
    children: FileTreeItem[];
    expanded: boolean;
    loaded: boolean;
    depth: number;
}

export interface IFileTreeViewProps {
    /** 目标目录路径，如 '/'、'/projects/3/src' */
    rootPath: string;
    className?: string;
    /** 自定义 fileService，不传则使用 getProjectFileService() */
    fileService?: IFileService;
    /** 点击文件的回调 */
    onFileClick?: (entry: FileEntry) => void;
    /** 点击目录的回调 */
    onDirClick?: (entry: FileEntry) => void;
    /** 删除文件或目录的回调（可选，用于外部做额外处理如 toast 提示） */
    onDelete?: (entry: FileEntry) => void;
    /** 外部刷新 key，值变化时重新加载根目录 */
    refreshKey?: number;
}

// ─── 排序：目录在前，按名称排序 ───────────────────────────────

function sortEntries(entries: FileEntry[]): FileEntry[] {
    return [...entries].sort((a, b) => {
        if (a.isDirectory !== b.isDirectory) {
            return a.isDirectory ? -1 : 1;
        }
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
}

function entryToItem(entry: FileEntry, depth: number): FileTreeItem {
    return {
        entry,
        children: [],
        expanded: false,
        loaded: false,
        depth,
    };
}

// ─── 单节点组件 ────────────────────────────────────────────────

interface TreeNodeRowProps {
    item: FileTreeItem;
    onToggle: (item: FileTreeItem) => void;
    onDelete?: (item: FileTreeItem) => void;
}

const TreeNodeRow: React.FC<TreeNodeRowProps> = ({ item, onToggle, onDelete }) => {
    const { entry, depth } = item;
    const paddingLeft = 8 + depth * 16;

    const handleClick = () => {
        onToggle(item);
    };

    const handleDelete = (e: React.MouseEvent) => {
        e.stopPropagation();
        onDelete?.(item);
    };

    const FolderIcon = item.expanded ? FolderOpen : Folder;
    const FileIcon = getFileIconComponent(entry.name);

    return (
        <div
            className={cn(
                "group flex items-center gap-1.5 px-2 py-1 transition-colors select-none",
                entry.isDirectory
                    ? "cursor-pointer hover:bg-gray-100 dark:hover:bg-slate-800"
                    : "cursor-default hover:bg-gray-50 dark:hover:bg-slate-800/50"
            )}
            style={{ paddingLeft }}
            onClick={handleClick}
        >
            {/* 展开/折叠箭头（仅目录） */}
            <span className="flex-shrink-0 w-4 flex items-center justify-center">
                {entry.isDirectory ? (
                    <ChevronRight
                        className={cn(
                            "h-3.5 w-3.5 text-gray-400 dark:text-slate-500 transition-transform",
                            item.expanded && "rotate-90"
                        )}
                    />
                ) : null}
            </span>

            {/* 图标 */}
            {entry.isDirectory ? (
                <FolderIcon className={cn(
                    "h-4 w-4 flex-shrink-0",
                    item.expanded ? "text-primary" : "text-gray-400 dark:text-slate-500"
                )} />
            ) : (
                <FileIcon className="h-4 w-4 flex-shrink-0 text-gray-400 dark:text-slate-500" />
            )}

            {/* 文件名 */}
            <span className={cn(
                "text-xs truncate flex-1 min-w-0",
                entry.isDirectory
                    ? "font-medium text-gray-700 dark:text-slate-300"
                    : "text-gray-600 dark:text-slate-400"
            )}>
                {entry.name}
            </span>

            {/* 文件大小（仅文件） */}
            {!entry.isDirectory && (
                <span className="text-[10px] text-gray-400 dark:text-slate-500 flex-shrink-0 ml-1">
                    {formatBytes(entry.size)}
                </span>
            )}

            {/* 删除按钮（hover 显示） */}
            {onDelete && (
                <button
                    className={cn(
                        "ml-1 p-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity",
                        "text-gray-400 hover:text-red-500 dark:text-slate-500 dark:hover:text-red-400",
                        "focus:opacity-100 focus:outline-none"
                    )}
                    title="删除"
                    onClick={handleDelete}
                >
                    <Trash2 className="h-3.5 w-3.5" />
                </button>
            )}
        </div>
    );
};

// ─── 主组件 ────────────────────────────────────────────────────

export default function FileTreeView({
    rootPath,
    className,
    fileService,
    onFileClick,
    onDirClick,
    onDelete,
    refreshKey,
}: IFileTreeViewProps) {
    const [rootItems, setRootItems] = useState<FileTreeItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // 获取文件服务
    const service = useMemo(() => fileService || getProjectFileService(), [fileService]);

    // 加载根目录的直接子项
    const loadRoot = useCallback(async () => {
        if (!service) return;
        setLoading(true);
        setError(null);
        try {
            const list = await service.readDir(rootPath, {});
            const sorted = sortEntries(list);
            const items = sorted.map(e => entryToItem(e, 0));
            setRootItems(items);
        } catch (err: any) {
            console.error('FileTreeView: failed to read directory', rootPath, err);
            setError(err?.message || 'Failed to read directory');
            setRootItems([]);
        } finally {
            setLoading(false);
        }
    }, [service, rootPath]);

    useEffect(() => {
        loadRoot();
    }, [loadRoot, refreshKey]);

    // 展开/折叠目录，懒加载子项
    const handleToggle = useCallback(async (targetItem: FileTreeItem) => {
        if (!targetItem.entry.isDirectory) {
            onFileClick?.(targetItem.entry);
            return;
        }

        onDirClick?.(targetItem.entry);

        // 折叠
        if (targetItem.expanded) {
            // 递归更新折叠状态
            const updateCollapse = (items: FileTreeItem[]): FileTreeItem[] =>
                items.map(item => {
                    if (item === targetItem) {
                        return { ...item, expanded: false };
                    }
                    if (item.children.length > 0) {
                        return { ...item, children: updateCollapse(item.children) };
                    }
                    return item;
                });
            setRootItems(prev => updateCollapse(prev));
            return;
        }

        // 展开
        const expandAndLoad = async (items: FileTreeItem[]): Promise<FileTreeItem[]> => {
            const result: FileTreeItem[] = [];
            for (const item of items) {
                if (item === targetItem) {
                    let children = item.children;
                    // 如果未加载过，加载子目录
                    if (!item.loaded) {
                        try {
                            const list = await service.readDir(item.entry.path, {});
                            const sorted = sortEntries(list);
                            children = sorted.map(e => entryToItem(e, item.depth + 1));
                        } catch (err) {
                            console.error('FileTreeView: failed to load children', item.entry.path, err);
                            children = [];
                        }
                    }
                    result.push({
                        ...item,
                        expanded: true,
                        loaded: true,
                        children,
                    });
                } else if (item.children.length > 0) {
                    result.push({
                        ...item,
                        children: await expandAndLoad(item.children),
                    });
                } else {
                    result.push(item);
                }
            }
            return result;
        };

        setRootItems(await expandAndLoad(rootItems));
    }, [service, rootItems, onFileClick, onDirClick]);

    // 删除文件或目录
    const handleDelete = useCallback(async (targetItem: FileTreeItem) => {
        if (!service) return;
        try {
            if (targetItem.entry.isDirectory) {
                await service.rmdir(targetItem.entry.path, true);
            } else {
                await service.deleteFile(targetItem.entry.path);
            }
            onDelete?.(targetItem.entry);
            // 删除成功后刷新根目录
            await loadRoot();
        } catch (err: any) {
            console.error('FileTreeView: failed to delete', targetItem.entry.path, err);
            // 可以在这里添加错误提示
        }
    }, [service, onDelete, loadRoot]);

    // 递归渲染树节点
    const renderTree = useCallback((items: FileTreeItem[]): React.ReactNode => {
        return items.map(item => (
            <div key={item.entry.path}>
                <TreeNodeRow item={item} onToggle={handleToggle} onDelete={handleDelete} />
                {item.expanded && item.children.length > 0 && (
                    <div>
                        {renderTree(item.children)}
                    </div>
                )}
            </div>
        ));
    }, [handleToggle, handleDelete]);

    return (
        <div className={cn("flex flex-col overflow-hidden", className)}>
            {/* 内容区 */}
            <div className="flex-1 overflow-y-auto min-h-0">
                {loading ? (
                    <div className="flex items-center justify-center py-8">
                        <Loader2 className="animate-spin h-5 w-5 text-gray-400" />
                    </div>
                ) : error ? (
                    <div className="flex flex-col items-center justify-center py-8 text-center px-3">
                        <Folder className="h-8 w-8 text-gray-300 dark:text-slate-600 mb-2" />
                        <span className="text-xs text-gray-400 dark:text-slate-500">{error}</span>
                    </div>
                ) : rootItems.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-center px-3">
                        <FolderOpen className="h-8 w-8 text-gray-300 dark:text-slate-600 mb-2" />
                        <span className="text-xs text-gray-400 dark:text-slate-500">Empty directory</span>
                    </div>
                ) : (
                    <div className="py-1">
                        {renderTree(rootItems)}
                    </div>
                )}
            </div>
        </div>
    );
}