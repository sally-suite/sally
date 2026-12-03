import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Folder,
    FolderOpen,
    ChevronRight,
    Loader2,
    Trash2,
} from "lucide-react";
import { cn } from 'chat-list/lib/utils';
import { getProjectFileService, FileEntry, IFileService } from 'chat-list/service/file';
import FileIcon from 'chat-list/components/file-list-viewer/file-icon';


function formatBytes(bytes?: number, decimals = 2): string {
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}


export interface FileTreeItem {
    entry: FileEntry;
    children: FileTreeItem[];
    expanded: boolean;
    loaded: boolean;
    depth: number;
}

export interface IFileTreeViewProps {
    rootPath: string;
    className?: string;
    fileService?: IFileService;
    onFileClick?: (entry: FileEntry) => void;
    onDirClick?: (entry: FileEntry) => void;
    onDelete?: (entry: FileEntry) => void;
    refreshKey?: number;
}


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

    return (
        <div
            className={cn(
                "group flex items-center gap-1.5 px-2 py-1 transition-colors select-none",
                entry.isDirectory
                    ? "cursor-pointer hover:bg-gray-100 dark:hover:bg-accent"
                    : "cursor-default hover:bg-gray-50 dark:hover:bg-accent/50"
            )}
            style={{ paddingLeft }}
            onClick={handleClick}
        >
            <span className="flex-shrink-0 w-4 flex items-center justify-center">
                {entry.isDirectory ? (
                    <ChevronRight
                        className={cn(
                            "h-3.5 w-3.5 text-gray-400 dark:text-muted-foreground transition-transform",
                            item.expanded && "rotate-90"
                        )}
                    />
                ) : null}
            </span>

            {entry.isDirectory ? (
                <FolderIcon className={cn(
                    "h-4 w-4 flex-shrink-0",
                    item.expanded ? "text-primary" : "text-gray-400 dark:text-muted-foreground"
                )} />
            ) : (
                <FileIcon filename={entry.name} className="h-[18px] w-[18px] flex-shrink-0" />
            )}

            <span className={cn(
                "text-xs truncate flex-1 min-w-0",
                entry.isDirectory
                    ? "font-medium text-gray-700 dark:text-foreground"
                    : "text-gray-600 dark:text-muted-foreground"
            )}>
                {entry.name}
            </span>

            {!entry.isDirectory && (
                <span className="text-[10px] text-gray-400 dark:text-muted-foreground flex-shrink-0 ml-1">
                    {formatBytes(entry.size)}
                </span>
            )}

            {onDelete && (
                <button
                    className={cn(
                        "ml-1 p-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity",
                        "text-gray-400 hover:text-red-500 dark:text-muted-foreground dark:hover:text-red-400",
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

    const service = useMemo(() => fileService || getProjectFileService(), [fileService]);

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

    const handleToggle = useCallback(async (targetItem: FileTreeItem) => {
        if (!targetItem.entry.isDirectory) {
            onFileClick?.(targetItem.entry);
            return;
        }

        onDirClick?.(targetItem.entry);

        if (targetItem.expanded) {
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

        const expandAndLoad = async (items: FileTreeItem[]): Promise<FileTreeItem[]> => {
            const result: FileTreeItem[] = [];
            for (const item of items) {
                if (item === targetItem) {
                    let children = item.children;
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

    const handleDelete = useCallback(async (targetItem: FileTreeItem) => {
        if (!service) return;
        try {
            if (targetItem.entry.isDirectory) {
                await service.rmdir(targetItem.entry.path, true);
            } else {
                await service.deleteFile(targetItem.entry.path);
            }
            onDelete?.(targetItem.entry);
            await loadRoot();
        } catch (err: any) {
            console.error('FileTreeView: failed to delete', targetItem.entry.path, err);
        }
    }, [service, onDelete, loadRoot]);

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
            <div className="flex-1 overflow-y-auto min-h-0">
                {loading ? (
                    <div className="flex items-center justify-center py-8">
                        <Loader2 className="animate-spin h-5 w-5 text-gray-400" />
                    </div>
                ) : error ? (
                    <div className="flex flex-col items-center justify-center py-8 text-center px-3">
                        <Folder className="h-8 w-8 text-gray-300 dark:text-muted-foreground mb-2" />
                        <span className="text-xs text-gray-400 dark:text-muted-foreground">{error}</span>
                    </div>
                ) : rootItems.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-center px-3">
                        <FolderOpen className="h-8 w-8 text-gray-300 dark:text-muted-foreground mb-2" />
                        <span className="text-xs text-gray-400 dark:text-muted-foreground">Empty directory</span>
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