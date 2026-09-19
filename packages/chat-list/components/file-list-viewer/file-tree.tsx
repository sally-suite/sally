import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import {
    Folder,
    FolderOpen,
    FileText,
    Image,
    Code,
    FileSpreadsheet,
    ChevronRight,
    Loader2,
    Inbox,
    Trash2,
    ExternalLink,
    List,
    ListTree,
    Check,
    Download,
} from "lucide-react";
import Tooltip from 'chat-list/components/tooltip';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import { getProjectFileService, FileEntry } from 'chat-list/service/file';
import useChatState from 'chat-list/hook/useChatState';

// ─── types ──────────────────────────────────────────────

type FileCategory = 'all' | 'image' | 'code' | 'excel' | 'word' | 'pdf';

// ─── helpers ────────────────────────────────────────────

function getFileCategory(filename: string): FileCategory {
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'];
    const codeExts = ['js', 'ts', 'jsx', 'tsx', 'py', 'java', 'c', 'cpp', 'h', 'hpp', 'cs', 'go', 'rs', 'rb', 'php', 'swift', 'kt', 'scala', 'sh', 'bash', 'zsh', 'ps1', 'bat', 'sql', 'html', 'css', 'scss', 'less', 'vue', 'svelte', 'gradle', 'cmake', 'makefile'];
    const dataExts = ['json', 'xml', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf'];
    const wordExts = ['doc', 'docx'];
    const excelExts = ['xls', 'xlsx', 'csv'];
    const pdfExts = ['pdf'];

    if (imageExts.includes(ext)) return 'image';
    if (codeExts.includes(ext) || dataExts.includes(ext)) return 'code';
    if (excelExts.includes(ext)) return 'excel';
    if (wordExts.includes(ext)) return 'word';
    if (pdfExts.includes(ext)) return 'pdf';
    return 'word';
}

function formatBytes(bytes?: number, decimals = 2): string {
    if (!bytes) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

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

/**
 * Check if a file entry matches the current file filter and search query.
 */
function fileMatchesFilter(entry: FileEntry, fileFilter: FileCategory, searchQuery: string): boolean {
    if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        if (!entry.name.toLowerCase().includes(q)) return false;
    }
    if (fileFilter !== 'all') {
        if (getFileCategory(entry.name) !== fileFilter) return false;
    }
    return true;
}

function sortEntries(entries: FileEntry[]): FileEntry[] {
    return [...entries].sort((a, b) => {
        if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
}

// ─── types ──────────────────────────────────────────────

interface ITreeNode {
    entry: FileEntry;
    children: ITreeNode[];
    expanded: boolean;
    loaded: boolean;
    depth: number;
}

function entryToNode(entry: FileEntry, depth: number): ITreeNode {
    return { entry, children: [], expanded: false, loaded: false, depth };
}

// ─── props ──────────────────────────────────────────────

export interface IFileTreeProps {
    isLocalStorage: boolean;
    onDeleteFile?: (path: string, e: React.MouseEvent) => void;
    onOpenFile?: (path: string, e: React.MouseEvent) => void;
    onDownloadFile?: (path: string, e: React.MouseEvent) => void;
    onToggleSelect?: (path: string) => void;
    onPreviewFile?: (path: string) => void;
    selectedFiles?: Set<string>;
    /** Path of the file currently being loaded for preview (shows a spinner on that node) */
    previewLoadingPath?: string | null;
    viewMode?: string;
    onToggleViewMode?: () => void;
    fileFilter?: FileCategory;
    searchQuery?: string;
}

// ─── TreeNodeRow ────────────────────────────────────────

interface TreeNodeRowProps {
    item: ITreeNode;
    selectedFiles: Set<string>;
    isLocalStorage: boolean;
    onToggle: (item: ITreeNode) => void;
    onToggleSelect: (path: string) => void;
    onDeleteFile: (path: string, e: React.MouseEvent) => void;
    onOpenFile: (path: string, e: React.MouseEvent) => void;
    onDownloadFile: (path: string, e: React.MouseEvent) => void;
    onPreviewFile?: (path: string) => void;
    /** True while this file's content is being loaded for preview */
    isLoading?: boolean;
}

const TreeNodeRow: React.FC<TreeNodeRowProps> = ({
    item,
    selectedFiles,
    isLocalStorage,
    onToggle,
    onToggleSelect,
    onDeleteFile,
    onOpenFile,
    onDownloadFile,
    onPreviewFile,
    isLoading,
}) => {
    const { entry, depth, expanded } = item;
    const paddingLeft = 8 + depth * 16;
    const isSelected = selectedFiles.has(entry.path);
    const FileIcon = getFileIconComponent(entry.name);

    const handleClick = () => {
        // Ignore clicks on a file while its preview is loading to avoid
        // triggering duplicate concurrent loads
        if (isLoading && !entry.isDirectory) {
            return;
        }
        if (entry.isDirectory) {
            onToggle(item);
        } else {
            onPreviewFile?.(entry.path);
        }
    };

    return (
        <div
            className={cn(
                "group relative flex items-center gap-1.5 px-2 py-1 transition-colors select-none",
                entry.isDirectory
                    ? "cursor-pointer hover:bg-gray-100 dark:hover:bg-slate-800"
                    : "cursor-default hover:bg-gray-50 dark:hover:bg-slate-800/50",
                isSelected && !entry.isDirectory ? "bg-primary/5 dark:bg-primary/10" : "",
                isLoading && !entry.isDirectory && "opacity-70"
            )}
            style={{ paddingLeft }}
            onClick={handleClick}
        >
            {/* expand/collapse arrow */}
            <span className="flex-shrink-0 w-4 flex items-center justify-center">
                {entry.isDirectory ? (
                    <ChevronRight
                        className={cn(
                            "h-3.5 w-3.5 text-gray-400 dark:text-slate-500 transition-transform",
                            expanded && "rotate-90"
                        )}
                    />
                ) : null}
            </span>

            {/* icon */}
            {entry.isDirectory ? (
                expanded ? (
                    <FolderOpen className="h-4 w-4 flex-shrink-0 text-primary" />
                ) : (
                    <Folder className="h-4 w-4 flex-shrink-0 text-gray-400 dark:text-slate-500" />
                )
            ) : isLoading ? (
                <Loader2 className="h-4 w-4 flex-shrink-0 animate-spin text-primary" />
            ) : (
                <FileIcon className="h-4 w-4 flex-shrink-0 text-gray-400 dark:text-slate-500" />
            )}

            {/* checkbox (files only) */}
            {!entry.isDirectory && (
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onToggleSelect(entry.path);
                    }}
                    className={cn(
                        "h-3 w-3 rounded border flex items-center justify-center flex-shrink-0 transition-colors cursor-pointer",
                        isSelected
                            ? "bg-primary border-primary"
                            : "border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                    )}
                >
                    {isSelected && <Check className="h-2 w-2 text-white stroke-[3]" />}
                </button>
            )}

            {/* name */}
            <Tooltip tip={entry.name}>
                <span
                    className={cn(
                        "text-xs truncate flex-1 min-w-0",
                        entry.isDirectory
                            ? "font-medium text-gray-700 dark:text-slate-300"
                            : "text-gray-600 dark:text-slate-400"
                    )}
                >
                    {entry.name}
                </span>
            </Tooltip>

            {/* file size */}
            {!entry.isDirectory && (
                <span className="text-[10px] text-gray-400 dark:text-slate-500 flex-shrink-0 ml-1">
                    {formatBytes(entry.size)}
                </span>
            )}

            {/* action buttons (hover, files only) */}
            {!entry.isDirectory && (
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-white dark:bg-black pl-1">
                    {isLocalStorage && (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                onOpenFile(entry.path, e);
                            }}
                            className="p-1 text-gray-400 dark:text-slate-500 hover:text-primary rounded hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                        >
                            <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                    )}
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            onDownloadFile(entry.path, e);
                        }}
                        className="p-1 text-gray-400 dark:text-slate-500 hover:text-primary rounded hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                    >
                        <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            onDeleteFile(entry.path, e);
                        }}
                        className="p-1 text-gray-400 dark:text-slate-500 hover:text-red-500 rounded hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            )}
        </div>
    );
};

// ─── FileTree ───────────────────────────────────────────

export default function FileTree(props: IFileTreeProps) {
    const { isLocalStorage, onDeleteFile, onOpenFile, onDownloadFile, onToggleSelect, onPreviewFile, previewLoadingPath, fileFilter = 'all', searchQuery = '' } = props;
    const { t } = useTranslation(['base']);
    const [rootItems, setRootItems] = useState<ITreeNode[]>([]);
    const [loading, setLoading] = useState(false);
    const { currentProject } = useChatState();
    const serviceRef = useRef<ReturnType<typeof getProjectFileService> | null>(null);

    // Keep serviceRef in sync with currentProject
    serviceRef.current = getProjectFileService();

    const selectedFiles = props.selectedFiles || new Set<string>();

    /**
     * Recursively filter tree nodes based on fileFilter and searchQuery.
     * - Directories are always kept visible (so users can navigate into them).
     * - File nodes: keep only if fileMatchesFilter is true.
     * - For expanded directories with loaded children, also filter children.
     */
    const filterNodes = useCallback((nodes: ITreeNode[]): ITreeNode[] => {
        const isFiltering = fileFilter !== 'all' || searchQuery.trim().length > 0;
        if (!isFiltering) return nodes; // no filtering needed

        const result: ITreeNode[] = [];
        for (const node of nodes) {
            if (node.entry.isDirectory) {
                // Directories are always visible
                const filteredChildren = filterNodes(node.children);
                result.push({ ...node, children: filteredChildren });
            } else {
                // File node: check filter
                if (fileMatchesFilter(node.entry, fileFilter, searchQuery)) {
                    result.push(node);
                }
            }
        }
        return result;
    }, [fileFilter, searchQuery]);

    const filteredRootItems = useMemo(() => {
        return filterNodes(rootItems);
    }, [rootItems, filterNodes]);

    const loadRoot = useCallback(async () => {
        const service = serviceRef.current;
        if (!service) return;
        setLoading(true);
        try {
            const list = await service.readDir('/', {});
            const sorted = sortEntries(list);
            setRootItems(sorted.map(e => entryToNode(e, 0)));
        } catch (err) {
            console.error('FileTree: failed to read root', err);
            setRootItems([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (currentProject) {
            loadRoot();
        } else {
            setRootItems([]);
        }
    }, [currentProject, loadRoot]);

    const handleToggle = useCallback(async (targetItem: ITreeNode) => {
        const service = serviceRef.current;
        if (!service) return;
        if (!targetItem.entry.isDirectory) return;

        // collapse
        if (targetItem.expanded) {
            const updateCollapse = (items: ITreeNode[]): ITreeNode[] =>
                items.map(item => {
                    if (item === targetItem) return { ...item, expanded: false };
                    if (item.children.length > 0) return { ...item, children: updateCollapse(item.children) };
                    return item;
                });
            setRootItems(prev => updateCollapse(prev));
            return;
        }

        // expand + lazy load
        const expandAndLoad = async (items: ITreeNode[]): Promise<ITreeNode[]> => {
            const result: ITreeNode[] = [];
            for (const item of items) {
                if (item === targetItem) {
                    let children = item.children;
                    if (!item.loaded) {
                        try {
                            const list = await service.readDir(item.entry.path, {});
                            const sorted = sortEntries(list);
                            children = sorted.map(e => entryToNode(e, item.depth + 1));
                        } catch (err) {
                            console.error('FileTree: failed to load children', item.entry.path, err);
                            children = [];
                        }
                    }
                    result.push({ ...item, expanded: true, loaded: true, children });
                } else if (item.children.length > 0) {
                    result.push({ ...item, children: await expandAndLoad(item.children) });
                } else {
                    result.push(item);
                }
            }
            return result;
        };

        setRootItems(await expandAndLoad(rootItems));
    }, [rootItems]);

    const renderTree = useCallback((items: ITreeNode[]): React.ReactNode => {
        return items.map(item => (
            <div key={item.entry.path}>
                <TreeNodeRow
                    item={item}
                    selectedFiles={selectedFiles}
                    isLocalStorage={isLocalStorage}
                    onToggle={handleToggle}
                    onToggleSelect={onToggleSelect || ((_path: string) => { /* no-op */ })}
                    onDeleteFile={onDeleteFile || ((_path: string, _e: React.MouseEvent) => { /* no-op */ })}
                    onOpenFile={onOpenFile || ((_path: string, _e: React.MouseEvent) => { /* no-op */ })}
                    onDownloadFile={onDownloadFile || ((_path: string, _e: React.MouseEvent) => { /* no-op */ })}
                    onPreviewFile={onPreviewFile}
                    isLoading={item.entry.path === previewLoadingPath}
                />
                {item.expanded && item.children.length > 0 && (
                    <div>{renderTree(item.children)}</div>
                )}
            </div>
        ));
    }, [handleToggle, selectedFiles, isLocalStorage, onToggleSelect, onDeleteFile, onOpenFile, onDownloadFile, previewLoadingPath]);

    if (!currentProject) {
        return (
            <div className="flex flex-col items-center justify-center flex-1 text-center py-20 dark:bg-black">
                <Folder className="h-12 w-12 text-gray-300 dark:text-slate-600 mb-2" />
                <span className="text-sm text-gray-500 dark:text-slate-400 font-semibold">{t('common.no_active_project', 'No Active Project')}</span>
            </div>
        );
    }

    const showEmpty = !loading && rootItems.length === 0;

    return (
        <div className="flex-1 overflow-y-auto min-h-0 dark:bg-black">
            {loading ? (
                <div className="flex justify-center items-center py-12">
                    <Loader2 className="animate-spin h-6 w-6 text-primary" />
                </div>
            ) : showEmpty ? (
                <div className="flex flex-col items-center justify-center py-16 text-center px-3 dark:bg-black">
                    <Inbox className="h-10 w-10 text-gray-300 dark:text-slate-600 mb-2" />
                    <span className="text-sm text-gray-500 dark:text-slate-400 font-medium">{t('common.no_files', 'No files in this project')}</span>
                </div>
            ) : filteredRootItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center px-3 dark:bg-black">
                    <Inbox className="h-10 w-10 text-gray-300 dark:text-slate-600 mb-2" />
                    <span className="text-sm text-gray-500 dark:text-slate-400 font-medium">{t('common.no_matching_files', 'No matching files')}</span>
                </div>
            ) : (
                <>
                    <div className="flex items-center justify-between mb-1.5 px-2">
                        <div className="text-[10px] font-semibold text-gray-400 dark:text-slate-500 uppercase tracking-wider">
                            {t('common.files', 'Files')}
                        </div>
                        {props.onToggleViewMode && (
                            <button
                                onClick={props.onToggleViewMode}
                                className="p-0.5 rounded text-gray-400 hover:text-primary hover:bg-primary/8 transition-colors"
                                title={props.viewMode === 'tree' ? 'List view' : 'Tree view'}
                            >
                                {props.viewMode === 'tree' ? <List className="h-3.5 w-3.5" /> : <ListTree className="h-3.5 w-3.5" />}
                            </button>
                        )}
                    </div>
                    <div className="py-1">{renderTree(filteredRootItems)}</div>
                </>
            )}
        </div>
    );
}