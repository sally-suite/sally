import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import {
    Folder,
    FolderOpen,
    ChevronRight,
    Loader2,
    Inbox,
    Trash2,
    ExternalLink,
    List,
    ListTree,
    Check,
    Download,
    FolderPlus,
    RefreshCw,
    ArrowUpAZ,
    ArrowDownAZ,
    ArrowUpNarrowWide,
    ArrowDownWideNarrow,
} from "lucide-react";
import Tooltip from 'chat-list/components/tooltip';
import FileIcon from 'chat-list/components/file-list-viewer/file-icon';
import ImageHoverCard, { type IHoverPreviewState } from 'chat-list/components/file-list-viewer/image-hover-card';
import { isImageFile } from 'chat-list/components/file-list-viewer/image-preview';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import { getProjectFileService, FileEntry } from 'chat-list/service/file';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { isPathWikiIndexed } from 'chat-list/hook/useWikiIndexedProjectFiles';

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

// Pinyin-aware name collator: sorts Chinese names by pinyin and keeps
// alphabetical order for Latin names (relies on the runtime's ICU data,
// which is complete in Electron/Chromium and modern browsers).
const nameCollator = new Intl.Collator('zh-Hans-CN-u-co-pinyin', { sensitivity: 'base' });

export type SortKey = 'name' | 'time';
export type SortOrder = 'asc' | 'desc';

function compareNames(a: string, b: string, order: SortOrder = 'asc'): number {
    return order === 'asc' ? nameCollator.compare(a, b) : nameCollator.compare(b, a);
}

/** Compare two file entries by the given key, falling back to name order for ties. */
function compareEntries(a: FileEntry, b: FileEntry, sortKey: SortKey, order: SortOrder): number {
    if (sortKey === 'time') {
        const ta = a.lastModified ?? 0;
        const tb = b.lastModified ?? 0;
        if (ta !== tb) {
            return order === 'asc' ? ta - tb : tb - ta;
        }
    }
    return compareNames(a.name, b.name, 'asc');
}

function sortEntries(entries: FileEntry[], sortKey: SortKey, order: SortOrder = 'asc'): FileEntry[] {
    return [...entries].sort((a, b) => {
        if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
        return compareEntries(a, b, sortKey, order);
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

function compareNodes(a: ITreeNode, b: ITreeNode, sortKey: SortKey = 'name', order: SortOrder = 'asc'): number {
    if (a.entry.isDirectory !== b.entry.isDirectory) return a.entry.isDirectory ? -1 : 1;
    return compareEntries(a.entry, b.entry, sortKey, order);
}

/**
 * Build a fully expanded tree from a flat list of matched files (deep search).
 * Directory nodes along each file path are synthesized automatically so that
 * matches in never-loaded subdirectories are visible with their location.
 */
function buildSearchTree(files: FileEntry[], sortKey: SortKey = 'name', order: SortOrder = 'asc'): ITreeNode[] {
    const root: ITreeNode[] = [];
    const findOrCreateDir = (nodes: ITreeNode[], name: string, path: string, depth: number): ITreeNode => {
        let node = nodes.find(n => n.entry.isDirectory && n.entry.name === name);
        if (!node) {
            node = { entry: { name, path, isDirectory: true }, children: [], expanded: true, loaded: true, depth };
            nodes.push(node);
        }
        return node;
    };
    const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path) || compareEntries(a, b, sortKey, order));
    for (const file of sorted) {
        const segments = file.path.split('/').filter(Boolean);
        const fileName = segments.pop() as string;
        let nodes = root;
        let prefix = '';
        for (const seg of segments) {
            prefix += `/${seg}`;
            const dir = findOrCreateDir(nodes, seg, prefix, segments.length ? prefix.split('/').length - 1 : 0);
            nodes = dir.children;
        }
        nodes.push({ entry: { ...file, name: fileName }, children: [], expanded: false, loaded: true, depth: segments.length });
    }
    const sortNodes = (nodes: ITreeNode[]): ITreeNode[] => {
        nodes.sort((a, b) => compareNodes(a, b, sortKey, order));
        nodes.forEach(n => sortNodes(n.children));
        return nodes;
    };
    return sortNodes(root);
}

// ─── props ──────────────────────────────────────────────

export interface IFileTreeProps {
    isLocalStorage: boolean;
    onDeleteFile?: (path: string, e: React.MouseEvent) => void;
    onDeleteFolder?: (path: string, e: React.MouseEvent) => void;
    onOpenFile?: (path: string, e: React.MouseEvent) => void;
    onDownloadFile?: (path: string, e: React.MouseEvent) => void;
    onToggleSelect?: (path: string) => void;
    onToggleSelectPaths?: (paths: string[], selected: boolean) => void;
    onFolderSelectionChange?: (folders: string[]) => void;
    onFocusDirChange?: (dir: string) => void;
    refreshSignal?: number;
    onPreviewFile?: (path: string) => void;
    selectedFiles?: Set<string>;
    /** Path of the file currently being loaded for preview (shows a spinner on that node) */
    previewLoadingPath?: string | null;
    /** Path of the file currently being downloaded (shows a spinner on that node) */
    downloadingPath?: string | null;
    viewMode?: string;
    onToggleViewMode?: () => void;
    fileFilter?: FileCategory;
    searchQuery?: string;
    /** Sort key: by name (pinyin) or by modification time */
    sortKey?: SortKey;
    /** Sort direction (asc, desc) */
    sortOrder?: SortOrder;
    /** Change the sort key and/or direction */
    onSortChange?: (key: SortKey, order: SortOrder) => void;
    /** Show "Wiki" badge on files present in the project wiki index */
    wikiBadgeActive?: boolean;
    wikiIndexedPaths?: Set<string>;
}

// ─── TreeNodeRow ────────────────────────────────────────

interface TreeNodeRowProps {
    item: ITreeNode;
    selectedFiles: Set<string>;
    isLocalStorage: boolean;
    isFocused: boolean;
    onToggle: (item: ITreeNode) => void;
    onToggleSelect: (path: string) => void;
    onDeleteFile: (path: string, e: React.MouseEvent) => void;
    onDeleteFolder?: (path: string, e: React.MouseEvent) => void;
    onOpenFile: (path: string, e: React.MouseEvent) => void;
    onDownloadFile: (path: string, e: React.MouseEvent) => void;
    onPreviewFile?: (path: string) => void;
    onFocus: (path: string) => void;
    folderChecked: boolean;
    onToggleSelectFolder: (item: ITreeNode) => void;
    /** True while this file's content is being loaded for preview */
    isLoading?: boolean;
    /** True while this file is being downloaded */
    isDownloading?: boolean;
    /** Hover image preview: enter a row (image rows only report to the parent) */
    onImageRowHoverEnter?: (e: React.MouseEvent, item: ITreeNode) => void;
    /** Hover image preview: leave a row */
    onImageRowHoverLeave?: () => void;
    showWikiBadge?: boolean;
}

const TreeNodeRow: React.FC<TreeNodeRowProps> = ({
    item,
    selectedFiles,
    isLocalStorage,
    isFocused,
    onToggle,
    onToggleSelect,
    onDeleteFile,
    onDeleteFolder,
    onOpenFile,
    onDownloadFile,
    onPreviewFile,
    onFocus,
    folderChecked,
    onToggleSelectFolder,
    isLoading,
    isDownloading,
    onImageRowHoverEnter,
    onImageRowHoverLeave,
    showWikiBadge,
}) => {
    const { t } = useTranslation(['base']);
    const { entry, depth, expanded } = item;
    const paddingLeft = 8 + depth * 16;
    const isSelected = selectedFiles.has(entry.path);

    const handleClick = () => {
        // Ignore clicks on a file while it is loading (preview or download)
        // to avoid triggering duplicate concurrent operations
        if ((isLoading || isDownloading) && !entry.isDirectory) {
            return;
        }
        // Track the clicked node (file or directory) as the focused one
        onFocus(entry.path);
        if (entry.isDirectory) {
            onToggle(item);
        } else {
            onPreviewFile?.(entry.path);
        }
    };

    // Image rows rely on the hover preview card instead of the name tooltip
    const showNameTooltip = entry.isDirectory || !isImageFile(entry.name);
    const nameNode = (
        <span
            className={cn(
                "text-xs truncate flex-1 min-w-0",
                entry.isDirectory
                    ? "font-medium text-gray-700 dark:text-foreground"
                    : "text-gray-600 dark:text-muted-foreground"
            )}
        >
            {entry.name}
        </span>
    );

    return (
        <div
            className={cn(
                "group relative flex items-center gap-1.5 px-2 py-1 transition-colors select-none",
                entry.isDirectory
                    ? "cursor-pointer hover:bg-gray-100 dark:hover:bg-accent"
                    : "cursor-default hover:bg-gray-50 dark:hover:bg-accent/50",
                isSelected && !entry.isDirectory ? "bg-primary/5 dark:bg-primary/10" : "",
                isFocused && "bg-primary/10 dark:bg-primary/20",
                (isLoading || isDownloading) && !entry.isDirectory && "opacity-70"
            )}
            style={{ paddingLeft }}
            onClick={handleClick}
            onMouseEnter={(e) => onImageRowHoverEnter?.(e, item)}
            onMouseLeave={() => onImageRowHoverLeave?.()}
        >
            {/* expand/collapse arrow */}
            <span className="flex-shrink-0 w-4 flex items-center justify-center">
                {entry.isDirectory ? (
                    <ChevronRight
                        className={cn(
                            "h-3.5 w-3.5 text-gray-400 dark:text-muted-foreground transition-transform",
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
                    <Folder className="h-4 w-4 flex-shrink-0 text-gray-400 dark:text-muted-foreground" />
                )
            ) : (isLoading || isDownloading) ? (
                <Loader2 className="h-4 w-4 flex-shrink-0 animate-spin text-primary" />
            ) : (
                <FileIcon filename={entry.name} className="h-[18px] w-[18px] flex-shrink-0" />
            )}

            {/* checkbox (files: toggle itself; directories: select all descendant files) */}
            {entry.isDirectory ? (
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onToggleSelectFolder(item);
                    }}
                    className={cn(
                        "h-3 w-3 rounded border flex items-center justify-center flex-shrink-0 transition-colors cursor-pointer",
                        folderChecked
                            ? "bg-primary border-primary"
                            : "border-gray-300 dark:border-border bg-white dark:bg-card"
                    )}
                    title={t('common.select_all_files', 'Select all files in folder')}
                >
                    {folderChecked && <Check className="h-2 w-2 text-white stroke-[3]" />}
                </button>
            ) : (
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
                            : "border-gray-300 dark:border-border bg-white dark:bg-card"
                    )}
                >
                    {isSelected && <Check className="h-2 w-2 text-white stroke-[3]" />}
                </button>
            )}

            {/* name (image rows skip the tooltip: the hover preview card shows instead) */}
            {showNameTooltip ? <Tooltip tip={entry.name}>{nameNode}</Tooltip> : nameNode}

            {/* file size */}
            {!entry.isDirectory && (
                <span className="text-[10px] text-gray-400 dark:text-muted-foreground flex-shrink-0 ml-1">
                    {formatBytes(entry.size)}
                </span>
            )}
            {showWikiBadge && !entry.isDirectory && (
                <span className="text-[9px] px-1 py-0 rounded font-medium flex-shrink-0 text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-950">
                    ✓ Wiki
                </span>
            )}

            {/* action buttons (hover; files: download + delete, directories: delete only) */}
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-white dark:bg-card pl-1">
                {/* {isLocalStorage && !entry.isDirectory && (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                onOpenFile(entry.path, e);
                            }}
                            className="p-1 text-gray-400 dark:text-muted-foreground hover:text-primary rounded hover:bg-gray-100 dark:hover:bg-accent transition-colors"
                        >
                            <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                    )} */}
                    {!entry.isDirectory && (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                onDownloadFile(entry.path, e);
                            }}
                            className="p-1 text-gray-400 dark:text-muted-foreground hover:text-primary rounded hover:bg-gray-100 dark:hover:bg-accent transition-colors"
                        >
                            <Download className="h-3.5 w-3.5" />
                        </button>
                    )}
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            if (entry.isDirectory) {
                                onDeleteFolder?.(entry.path, e);
                            } else {
                                onDeleteFile(entry.path, e);
                            }
                        }}
                        className="p-1 text-gray-400 dark:text-muted-foreground hover:text-red-500 rounded hover:bg-gray-100 dark:hover:bg-accent transition-colors"
                        title={entry.isDirectory
                            ? t('common.delete_folder', 'Delete Folder')
                            : t('common.delete_file', 'Delete File')}
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
            </div>
        </div>
    );
};

// ─── FileTree ───────────────────────────────────────────

export default function FileTree(props: IFileTreeProps) {
    const {
        isLocalStorage,
        onDeleteFile,
        onOpenFile,
        onDownloadFile,
        onToggleSelect,
        onToggleSelectPaths,
        onFolderSelectionChange,
        onFocusDirChange,
        refreshSignal,
        onPreviewFile,
        previewLoadingPath,
        downloadingPath,
        fileFilter = 'all',
        searchQuery = '',
        sortKey = 'name',
        sortOrder = 'asc',
        wikiBadgeActive,
        wikiIndexedPaths,
    } = props;
    const { t } = useTranslation(['base']);
    const [rootItems, setRootItems] = useState<ITreeNode[]>([]);
    const [loading, setLoading] = useState(false);
    // The currently focused node (file or directory): the last clicked one, defaults to root.
    const [focusPath, setFocusPath] = useState('/');
    // Inline folder creation: the directory path where the input row is shown.
    const [creatingIn, setCreatingIn] = useState<string | null>(null);
    const [newFolderName, setNewFolderName] = useState('');
    // Directories whose descendant files are fully selected via folder checkbox.
    const [selectedFolders, setSelectedFolders] = useState<Set<string>>(new Set());
    // Deep search result tree (non-null while a search query is active):
    // built by recursively listing ALL files (including unloaded subdirectories).
    const [searchTree, setSearchTree] = useState<ITreeNode[] | null>(null);
    // Hover image preview: one card for the whole tree (same pattern as FileList)
    const [hoverPreview, setHoverPreview] = useState<IHoverPreviewState | null>(null);
    const hoverTimerRef = useRef<number | null>(null);
    const currentProject = useProjectStore((s) => s.currentProject);
    const serviceRef = useRef<ReturnType<typeof getProjectFileService> | null>(null);

    // Keep serviceRef in sync with currentProject
    serviceRef.current = getProjectFileService();

    const clearHoverPreview = useCallback(() => {
        if (hoverTimerRef.current) {
            window.clearTimeout(hoverTimerRef.current);
            hoverTimerRef.current = null;
        }
        setHoverPreview(null);
    }, []);

    const handleImageRowHoverEnter = useCallback((e: React.MouseEvent, item: ITreeNode) => {
        if (item.entry.isDirectory || !isImageFile(item.entry.name)) return;
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        if (hoverTimerRef.current) {
            window.clearTimeout(hoverTimerRef.current);
        }
        hoverTimerRef.current = window.setTimeout(() => {
            setHoverPreview({ path: item.entry.path, name: item.entry.name, rect });
            hoverTimerRef.current = null;
        }, 300);
    }, []);

    // Clear the pending timer on unmount
    useEffect(() => () => {
        if (hoverTimerRef.current) {
            window.clearTimeout(hoverTimerRef.current);
        }
    }, []);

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
        // While searching, show the deep-search result tree (covers all
        // subdirectories, not just the ones already expanded/loaded).
        if (searchTree !== null) return searchTree;
        return filterNodes(rootItems);
    }, [rootItems, filterNodes, searchTree]);

    // File paths currently rendered in the tree, used by the header "select all"
    // checkbox so it toggles exactly what the user sees (root-level files plus
    // files inside expanded directories, honouring the active filter/search).
    // NOTE: ITreeNode wraps its data in `entry` — `node.path` does not exist.
    const visibleFilePaths = useMemo(() => {
        const paths: string[] = [];
        const collect = (nodes: ITreeNode[]) => {
            for (const node of nodes) {
                if (node.entry.isDirectory) {
                    collect(node.children);
                } else {
                    paths.push(node.entry.path);
                }
            }
        };
        collect(filteredRootItems);
        return paths;
    }, [filteredRootItems]);

    const allFilesSelected = useMemo(() => {
        if (visibleFilePaths.length === 0) return false;
        return visibleFilePaths.every(path => selectedFiles.has(path));
    }, [visibleFilePaths, selectedFiles]);

    const handleToggleSelectAll = useCallback(() => {
        if (visibleFilePaths.length === 0) return;
        const next = !allFilesSelected;
        onToggleSelectPaths?.(visibleFilePaths, next);
        // Keep folder checkboxes in sync: with no filter/search active, selecting
        // every visible file means every loaded folder is fully selected too.
        const isFiltering = fileFilter !== 'all' || searchQuery.trim().length > 0;
        setSelectedFolders(prev => {
            if (!next || isFiltering) return new Set<string>();
            const nextFolders = new Set(prev);
            const markLoaded = (nodes: ITreeNode[]) => {
                for (const node of nodes) {
                    if (!node.entry.isDirectory) continue;
                    if (node.loaded) nextFolders.add(node.entry.path);
                    markLoaded(node.children);
                }
            };
            markLoaded(filteredRootItems);
            return nextFolders;
        });
    }, [visibleFilePaths, allFilesSelected, onToggleSelectPaths, fileFilter, searchQuery, filteredRootItems]);

    const loadRoot = useCallback(async () => {
        const service = serviceRef.current;
        if (!service) return;
        setLoading(true);
        try {
            const list = await service.readDir('/', {});
            const sorted = sortEntries(list, sortKey, sortOrder);
            setRootItems(sorted.map(e => entryToNode(e, 0)));
        } catch (err) {
            console.error('FileTree: failed to read root', err);
            setRootItems([]);
        } finally {
            setLoading(false);
        }
    }, [sortOrder]);

    useEffect(() => {
        setFocusPath('/');
        setSelectedFolders(new Set());
        if (currentProject) {
            loadRoot();
        } else {
            setRootItems([]);
        }
    }, [currentProject, loadRoot]);

    // Deep search: when a search query or category filter is active, fetch the
    // full recursive file list (including subdirectories that were never expanded)
    // and build an expanded tree of matching files. Debounced to avoid
    // a request per keystroke.
    useEffect(() => {
        const q = searchQuery.trim();
        const isFiltering = q.length > 0 || fileFilter !== 'all';
        if (!isFiltering) {
            setSearchTree(null);
            return;
        }
        let cancelled = false;
        const timer = setTimeout(async () => {
            const service = serviceRef.current;
            if (!service) return;
            try {
                const list = await service.readDir('/', { recursive: true });
                if (cancelled) return;
                const matched = list.filter(e => !e.isDirectory && fileMatchesFilter(e, fileFilter, q));
                setSearchTree(buildSearchTree(matched, sortKey, sortOrder));
            } catch (err) {
                console.error('FileTree: deep search failed', err);
                if (!cancelled) setSearchTree(null);
            }
        }, 300);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [searchQuery, fileFilter, sortOrder]);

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
                            const sorted = sortEntries(list, sortKey, sortOrder);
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
    }, [rootItems, sortOrder]);

    /**
     * Reload the children of a specific directory (by path), keeping it expanded.
     * Used after creating a folder inside it.
     */
    const refreshNode = useCallback(async (dirPath: string) => {
        const service = serviceRef.current;
        if (!service) return;
        const update = async (items: ITreeNode[]): Promise<ITreeNode[]> => {
            const result: ITreeNode[] = [];
            for (const item of items) {
                if (item.entry.isDirectory && item.entry.path === dirPath) {
                    let children = item.children;
                    try {
                        const list = await service.readDir(item.entry.path, {});
                        children = sortEntries(list, sortKey, sortOrder).map(e => entryToNode(e, item.depth + 1));
                    } catch (err) {
                        console.error('FileTree: failed to reload children', item.entry.path, err);
                        children = [];
                    }
                    result.push({ ...item, expanded: true, loaded: true, children });
                } else if (item.children.length > 0) {
                    result.push({ ...item, children: await update(item.children) });
                } else {
                    result.push(item);
                }
            }
            return result;
        };
        setRootItems(await update(rootItems));
    }, [rootItems, sortOrder]);

    /**
     * Full reload of the tree that preserves the current expansion state:
     * snapshot expanded directory paths, refetch, and restore expanded nodes
     * (eagerly loading their children).
     */
    const refreshAll = useCallback(async () => {
        const service = serviceRef.current;
        if (!service) return;
        const expandedPaths = new Set<string>();
        const collect = (items: ITreeNode[]) => {
            for (const item of items) {
                if (item.entry.isDirectory && item.expanded) {
                    expandedPaths.add(item.entry.path);
                    collect(item.children);
                }
            }
        };
        collect(rootItems);
        try {
            const buildNode = async (entry: FileEntry, depth: number): Promise<ITreeNode> => {
                const node = entryToNode(entry, depth);
                if (entry.isDirectory && expandedPaths.has(entry.path)) {
                    node.expanded = true;
                    node.loaded = true;
                    try {
                        const list = await service.readDir(entry.path, {});
                        node.children = await Promise.all(sortEntries(list, sortKey, sortOrder).map(e => buildNode(e, depth + 1)));
                    } catch (err) {
                        console.error('FileTree: failed to reload children', entry.path, err);
                        node.children = [];
                    }
                }
                return node;
            };
            const list = await service.readDir('/', {});
            setRootItems(await Promise.all(sortEntries(list, sortKey, sortOrder).map(e => buildNode(e, 0))));
        } catch (err) {
            console.error('FileTree: failed to refresh tree', err);
        }
    }, [rootItems, sortOrder]);

    /**
     * Find a tree node by its entry path.
     */
    const findNode = useCallback((nodes: ITreeNode[], targetPath: string): ITreeNode | null => {
        for (const node of nodes) {
            if (node.entry.path === targetPath) return node;
            if (node.children.length > 0) {
                const found = findNode(node.children, targetPath);
                if (found) return found;
            }
        }
        return null;
    }, []);

    /**
     * Resolve the directory that "new folder" should target:
     * - root when nothing is focused;
     * - the focused directory itself;
     * - the parent directory of the focused file.
     */
    const resolveTargetDir = useCallback((): string => {
        if (focusPath === '/') return '/';
        const node = findNode(rootItems, focusPath);
        if (node?.entry.isDirectory) return node.entry.path;
        // Focused node is a file (or not found): fall back to its parent directory
        const idx = focusPath.lastIndexOf('/');
        const parent = idx > 0 ? focusPath.slice(0, idx) : '/';
        return parent;
    }, [focusPath, findNode, rootItems]);

    const handleRefresh = useCallback(async () => {
        // Refresh only the focused directory (or the whole tree when focus is root),
        // keeping the expansion/collapse state of the rest of the tree.
        const target = resolveTargetDir();
        if (target === '/') {
            await refreshAll();
        } else {
            await refreshNode(target);
        }
    }, [resolveTargetDir, refreshAll, refreshNode]);

    /**
     * Delete a folder (recursively) after user confirmation.
     * When the parent provides `onDeleteFolder` it is responsible for the
     * confirmation dialog and the actual deletion (same UX as file deletion);
     * otherwise fall back to an inline confirm() + rmdir.
     * In both cases this function handles the cleanup and tree refresh.
     */
    const handleDeleteFolder = useCallback(async (path: string, e: React.MouseEvent) => {
        e.stopPropagation();
        const service = serviceRef.current;
        if (!service) return;
        if (props.onDeleteFolder) {
            // Parent handles the confirmation dialog and the actual deletion
            // asynchronously (showAlert does not await user confirmation), so
            // we must NOT refresh here — the parent bumps refreshSignal after
            // rmdir completes. Only clean up local folder selection state.
            await props.onDeleteFolder(path, e);
            setSelectedFolders(prev => {
                const next = new Set(prev);
                for (const folderPath of prev) {
                    if (folderPath === path || folderPath.startsWith(`${path}/`)) {
                        next.delete(folderPath);
                    }
                }
                return next;
            });
            return;
        }
        const confirmed = window.confirm(
            t('common.confirm_delete_folder', 'Are you sure you want to delete this folder and all its contents?')
        );
        if (!confirmed) return;
        try {
            // Unselect all descendant files before removal
            if (onToggleSelectPaths) {
                const list = await service.readDir(path, { recursive: true });
                const filePaths = list.filter(f => !f.isDirectory).map(f => f.path);
                if (filePaths.length > 0) {
                    onToggleSelectPaths(filePaths, false);
                }
            }
            await service.rmdir(path, true);
        } catch (err) {
            console.error('FileTree: failed to delete folder', path, err);
            alert(t('common.delete_folder_failed', 'Failed to delete folder'));
            return;
        }
        // Drop the folder (and any descendant marker) from folder selection
        setSelectedFolders(prev => {
            const next = new Set(prev);
            for (const folderPath of prev) {
                if (folderPath === path || folderPath.startsWith(`${path}/`)) {
                    next.delete(folderPath);
                }
            }
            return next;
        });
        // Refresh the deleted folder's parent (or the whole tree)
        const idx = path.lastIndexOf('/');
        const parent = idx > 0 ? path.slice(0, idx) : '/';
        if (parent === '/') {
            await refreshAll();
        } else {
            await refreshNode(parent);
        }
    }, [props.onDeleteFolder, onToggleSelectPaths, refreshAll, refreshNode, t]);

    const handleFocus = useCallback((path: string) => {
        setFocusPath(path);
    }, []);

    /**
     * Toggle selection of all descendant files of a directory (fetched recursively).
     */
    const handleToggleSelectFolder = useCallback(async (targetItem: ITreeNode) => {
        const service = serviceRef.current;
        if (!service) return;
        const dirPath = targetItem.entry.path;
        const isSelected = selectedFolders.has(dirPath);
        let filePaths: string[] = [];
        try {
            const list = await service.readDir(dirPath, { recursive: true });
            filePaths = list.filter(e => !e.isDirectory).map(e => e.path);
        } catch (err) {
            console.error('FileTree: failed to list folder for selection', dirPath, err);
            return;
        }
        const next = new Set(selectedFolders);
        if (isSelected) {
            next.delete(dirPath);
        } else {
            next.add(dirPath);
        }
        setSelectedFolders(next);
        onToggleSelectPaths?.(filePaths, !isSelected);
    }, [selectedFolders, onToggleSelectPaths]);

    /**
     * File checkbox toggle: unmark any ancestor folders that were folder-selected,
     * since the selection is no longer "all files in that folder".
     */
    const handleFileToggleSelect = useCallback((path: string) => {
        setSelectedFolders(prev => {
            const next = new Set(prev);
            for (const folderPath of prev) {
                const prefix = folderPath === '/' ? '/' : `${folderPath}/`;
                if (path.startsWith(prefix)) {
                    next.delete(folderPath);
                }
            }
            return next;
        });
        onToggleSelect?.(path);
    }, [onToggleSelect]);

    // Report folder (checkbox) selection to the parent so it can include
    // folder paths in the chat context (e.g. empty folders).
    useEffect(() => {
        onFolderSelectionChange?.(Array.from(selectedFolders));
    }, [selectedFolders, onFolderSelectionChange]);

    // Report the resolved focus directory to the parent (used as upload target)
    useEffect(() => {
        onFocusDirChange?.(resolveTargetDir());
    }, [focusPath, rootItems, resolveTargetDir, onFocusDirChange]);

    // React to external refresh signals (e.g. after file upload): reload the
    // focused directory (or the whole tree, preserving expansion, when focus is root)
    const lastRefreshSignal = useRef(refreshSignal);
    useEffect(() => {
        if (refreshSignal === undefined) return;
        if (refreshSignal === lastRefreshSignal.current) return;
        lastRefreshSignal.current = refreshSignal;
        (async () => {
            // Always rebuild the whole tree (preserving expansion state):
            // the signal may come from operations targeting directories other
            // than the currently focused one (e.g. deleting a folder), so
            // refreshing only the focused directory would miss the change.
            await refreshAll();
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshSignal]);

    /**
     * Expand a directory (by path) so the inline creation input becomes visible.
     * Loads its children lazily if not loaded yet.
     */
    const expandNode = useCallback(async (dirPath: string) => {
        const service = serviceRef.current;
        if (!service) return;
        const update = async (items: ITreeNode[]): Promise<ITreeNode[]> => {
            const result: ITreeNode[] = [];
            for (const item of items) {
                if (item.entry.isDirectory && item.entry.path === dirPath) {
                    if (item.expanded) {
                        result.push(item);
                        continue;
                    }
                    let children = item.children;
                    if (!item.loaded) {
                        try {
                            const list = await service.readDir(item.entry.path, {});
                            children = sortEntries(list, sortKey, sortOrder).map(e => entryToNode(e, item.depth + 1));
                        } catch (err) {
                            console.error('FileTree: failed to load children', item.entry.path, err);
                            children = [];
                        }
                    }
                    result.push({ ...item, expanded: true, loaded: true, children });
                } else if (item.children.length > 0) {
                    result.push({ ...item, children: await update(item.children) });
                } else {
                    result.push(item);
                }
            }
            return result;
        };
        setRootItems(await update(rootItems));
    }, [rootItems, sortOrder]);

    /** Enter inline creation mode: show an input row under the target directory. */
    const handleCreateFolder = useCallback(async () => {
        const parent = resolveTargetDir();
        if (parent !== '/') {
            await expandNode(parent);
        }
        setCreatingIn(parent);
        setNewFolderName('');
    }, [resolveTargetDir, expandNode]);

    /** Commit the inline creation input: mkdir + refresh the parent directory. */
    const submitNewFolder = useCallback(async () => {
        const parent = creatingIn;
        if (!parent) return;
        const trimmed = newFolderName.trim();
        setCreatingIn(null);
        setNewFolderName('');
        if (!trimmed) return;
        if (trimmed.includes('/')) {
            alert(t('common.invalid_folder_name', 'Folder name cannot contain "/"'));
            return;
        }
        const target = `${parent === '/' ? '' : parent}/${trimmed}`;
        try {
            await serviceRef.current?.mkdir(target);
            if (parent === '/') {
                await loadRoot();
            } else {
                await refreshNode(parent);
            }
        } catch (err) {
            console.error('FileTree: failed to create folder', target, err);
            alert(t('common.create_folder_failed', 'Failed to create folder'));
        }
    }, [creatingIn, newFolderName, loadRoot, refreshNode, t]);

    /** Inline input row that simulates a child folder under the target directory. */
    const renderNewFolderInput = useCallback((depth: number) => (
        <div
            className="flex items-center gap-1.5 px-2 py-1 select-none"
            style={{ paddingLeft: 8 + depth * 16 }}
            onClick={(e) => e.stopPropagation()}
        >
            <span className="flex-shrink-0 w-4 flex items-center justify-center">
                <ChevronRight className="h-3.5 w-3.5 text-gray-400 dark:text-muted-foreground" />
            </span>
            <input
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        submitNewFolder();
                    } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setCreatingIn(null);
                    }
                }}
                onBlur={() => setCreatingIn(null)}
                placeholder={t('common.folder_name', 'Folder name')}
                className="flex-1 min-w-0 text-xs bg-transparent border border-primary/40 rounded px-1 py-0.5 outline-none focus:border-primary dark:bg-card"
            />
        </div>
    ), [newFolderName, submitNewFolder, t]);

    const renderTree = useCallback((items: ITreeNode[]): React.ReactNode => {
        return items.map(item => (
            <div key={item.entry.path}>
                <TreeNodeRow
                    item={item}
                    selectedFiles={selectedFiles}
                    isLocalStorage={isLocalStorage}
                    isFocused={item.entry.path === focusPath}
                    onToggle={handleToggle}
                    onFocus={handleFocus}
                    onToggleSelect={handleFileToggleSelect}
                    onToggleSelectFolder={handleToggleSelectFolder}
                    folderChecked={item.entry.isDirectory && selectedFolders.has(item.entry.path)}
                    onDeleteFile={onDeleteFile || ((_path: string, _e: React.MouseEvent) => { /* no-op */ })}
                    onDeleteFolder={props.onDeleteFolder || handleDeleteFolder}
                    onOpenFile={onOpenFile || ((_path: string, _e: React.MouseEvent) => { /* no-op */ })}
                    onDownloadFile={onDownloadFile || ((_path: string, _e: React.MouseEvent) => { /* no-op */ })}
                    onPreviewFile={onPreviewFile}
                    isLoading={item.entry.path === previewLoadingPath}
                    isDownloading={item.entry.path === downloadingPath}
                    onImageRowHoverEnter={handleImageRowHoverEnter}
                    onImageRowHoverLeave={clearHoverPreview}
                    showWikiBadge={Boolean(
                        wikiBadgeActive
                        && !item.entry.isDirectory
                        && isPathWikiIndexed(item.entry.path, wikiIndexedPaths ?? new Set()),
                    )}
                />
                {item.expanded && creatingIn === item.entry.path && renderNewFolderInput(item.depth + 1)}
                {item.expanded && item.children.length > 0 && (
                    <div>{renderTree(item.children)}</div>
                )}
            </div>
        ));
    }, [handleToggle, handleFocus, focusPath, creatingIn, renderNewFolderInput, handleFileToggleSelect, handleToggleSelectFolder, selectedFolders, selectedFiles, isLocalStorage, onDeleteFile, handleDeleteFolder, onOpenFile, onDownloadFile, previewLoadingPath, downloadingPath, sortKey, handleImageRowHoverEnter, clearHoverPreview, wikiBadgeActive, wikiIndexedPaths]);

    if (!currentProject) {
        return (
            <div className="flex flex-col items-center justify-center flex-1 text-center py-20 dark:bg-card">
                <Folder className="h-12 w-12 text-gray-300 dark:text-muted-foreground mb-2" />
                <span className="text-sm text-gray-500 dark:text-muted-foreground font-semibold">{t('common.no_active_project', 'No Active Project')}</span>
            </div>
        );
    }

    const showEmpty = !loading && rootItems.length === 0;

    return (
        <div className="flex-1 overflow-y-auto min-h-0 dark:bg-card flex flex-col">
            {/* Header toolbar: always visible so folders can be created even when empty */}
            <div className="flex items-center justify-between mb-1.5 px-2 flex-shrink-0">
                <div className="flex items-center gap-1.5">
                    <div className="text-[10px] font-semibold text-gray-400 dark:text-muted-foreground uppercase tracking-wider">
                        {t('common.files', 'Files')}
                    </div>
                    {visibleFilePaths.length > 0 && (
                        <button
                            type="button"
                            onClick={handleToggleSelectAll}
                            className={cn(
                                "h-3 w-3 rounded border flex items-center justify-center flex-shrink-0 transition-colors cursor-pointer",
                                allFilesSelected
                                    ? "bg-primary border-primary"
                                    : "border-gray-300 dark:border-border bg-white dark:bg-card"
                            )}
                            title={t('common.select_all', 'Select All')}
                        >
                            {allFilesSelected && <Check className="h-2 w-2 text-white stroke-[3]" />}
                        </button>
                    )}
                </div>
                <div className="flex items-center gap-0.5">

                    <button
                        onClick={handleCreateFolder}
                        disabled={loading}
                        className="p-0.5 rounded text-gray-400 hover:text-primary hover:bg-primary/8 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        title={t('common.new_folder', 'New folder') + (focusPath === '/' ? '' : ` (${focusPath})`)}
                    >
                        <FolderPlus className="h-3.5 w-3.5" />
                    </button>
                    <button
                        onClick={handleRefresh}
                        disabled={loading}
                        className="p-0.5 rounded text-gray-400 hover:text-primary hover:bg-primary/8 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        title={t('common.refresh', 'Refresh')}
                    >
                        <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                    {/* Sort by name */}
                    <button
                        onClick={() => props.onSortChange?.('name', sortKey === 'name' ? (sortOrder === 'asc' ? 'desc' : 'asc') : 'asc')}
                        className={cn(
                            "p-0.5 rounded hover:bg-primary/8 transition-colors",
                            sortKey === 'name' ? "text-primary" : "text-gray-400 hover:text-primary"
                        )}
                        title={sortOrder === 'asc'
                            ? t('common.sort_name_asc', 'Sort by name (A-Z / pinyin)')
                            : t('common.sort_name_desc', 'Sort by name (Z-A / pinyin)')}
                    >
                        {sortOrder === 'asc'
                            ? <ArrowDownAZ className="h-3.5 w-3.5" />
                            : <ArrowUpAZ className="h-3.5 w-3.5" />}
                    </button>
                    {/* Sort by modification time */}
                    <button
                        onClick={() => props.onSortChange?.('time', sortKey === 'time' ? (sortOrder === 'asc' ? 'desc' : 'asc') : 'desc')}
                        className={cn(
                            "p-0.5 rounded hover:bg-primary/8 transition-colors",
                            sortKey === 'time' ? "text-primary" : "text-gray-400 hover:text-primary"
                        )}
                        title={sortOrder === 'desc'
                            ? t('common.sort_time_desc', 'Sort by modified time (newest first)')
                            : t('common.sort_time_asc', 'Sort by modified time (oldest first)')}
                    >
                        {sortOrder === 'desc'
                            ? <ArrowDownWideNarrow className="h-3.5 w-3.5" />
                            : <ArrowUpNarrowWide className="h-3.5 w-3.5" />}
                    </button>
                    {/* <button
                        onClick={props.onToggleViewMode}
                        className="p-0.5 rounded text-gray-400 hover:text-primary hover:bg-primary/8 transition-colors"
                        title={props.viewMode === 'tree' ? 'List view' : 'Tree view'}
                    >
                        {props.viewMode === 'tree' ? <List className="h-3.5 w-3.5" /> : <ListTree className="h-3.5 w-3.5" />}
                    </button> */}
                </div>
            </div>
            {loading ? (
                <div className="flex justify-center items-center py-12">
                    <Loader2 className="animate-spin h-6 w-6 text-primary" />
                </div>
            ) : showEmpty ? (
                <div className="flex flex-col items-center justify-center py-16 text-center px-3 dark:bg-card">
                    {creatingIn === '/' ? (
                        renderNewFolderInput(0)
                    ) : (
                        <>
                            <Inbox className="h-10 w-10 text-gray-300 dark:text-muted-foreground mb-2" />
                            <span className="text-sm text-gray-500 dark:text-muted-foreground font-medium">{t('common.no_files', 'No files in this project')}</span>
                        </>
                    )}
                </div>
            ) : filteredRootItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center px-3 dark:bg-card">
                    <Inbox className="h-10 w-10 text-gray-300 dark:text-muted-foreground mb-2" />
                    <span className="text-sm text-gray-500 dark:text-muted-foreground font-medium">{t('common.no_matching_files', 'No matching files')}</span>
                </div>
            ) : (
                <div className="py-1">
                    {creatingIn === '/' && renderNewFolderInput(0)}
                    {renderTree(filteredRootItems)}
                </div>
            )}
            <ImageHoverCard preview={hoverPreview} />
        </div>
    );
}