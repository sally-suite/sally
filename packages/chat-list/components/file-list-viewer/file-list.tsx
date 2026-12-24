import React, { useRef, useState } from 'react';
import {
    FolderOpen,
    Trash2,
    Loader2,
    FileText,
    Inbox,
    FileUp,
    Image,
    Code,
    FileSpreadsheet,
    Search,
    ExternalLink,
    List,
    ListTree,
    Check,
    Download,
} from "lucide-react";
import Tooltip from 'chat-list/components/tooltip';
import FileIcon from 'chat-list/components/file-list-viewer/file-icon';
import ImageHoverCard, { IHoverPreviewState } from './image-hover-card';
import { isImageFile } from './image-preview';
import { Button } from 'chat-list/components/ui/button';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import { FileEntry } from 'chat-list/service/file';

type FileCategory = 'all' | 'image' | 'code' | 'excel' | 'word' | 'pdf';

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

export type ViewMode = 'list' | 'tree';

export interface IFileListProps {
    files: FileEntry[];
    loading: boolean;
    selectedFiles: Set<string>;
    isLocalStorage: boolean;
    filteredFiles: FileEntry[];
    viewMode: ViewMode;
    onToggleViewMode: () => void;
    onToggleSelect: (path: string) => void;
    onDeleteFile: (path: string, e: React.MouseEvent) => void;
    onOpenFile: (path: string, e: React.MouseEvent) => void;
    onDownloadFile: (path: string, e: React.MouseEvent) => void;
    onPreviewFile?: (path: string) => void;
    wikiEnabled?: boolean;
    wikiFiles?: Set<string>;
}

// ─── Shared filter/search header ────────────────────────

export interface IFileListHeaderProps {
    files: FileEntry[];
    fileFilter: FileCategory;
    searchQuery: string;
    searchInputRef: React.RefObject<HTMLInputElement>;
    onSearchChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onFilterClick: (key: FileCategory) => void;
    showUpload: boolean;
    uploading: boolean;
    dragOver: boolean;
    fileInputRef: React.RefObject<HTMLInputElement>;
    onFileUpload: (e: React.ChangeEvent<HTMLInputElement> | { target: { files: FileList | null } }) => void;
    onDragOver: (e: React.DragEvent) => void;
    onDragLeave: (e: React.DragEvent) => void;
    onDrop: (e: React.DragEvent) => void;
    /** Hide the category filter chips (pick mode uses a locked filter) */
    showCategories?: boolean;
}

const CATEGORIES: { key: FileCategory; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'all', label: 'All', icon: FolderOpen },
    { key: 'image', label: 'Image', icon: Image },
    { key: 'code', label: 'Code', icon: Code },
    { key: 'excel', label: 'Excel', icon: FileSpreadsheet },
    { key: 'word', label: 'Word', icon: FileText },
    { key: 'pdf', label: 'PDF', icon: FileText },
];

export function FileListHeader(props: IFileListHeaderProps) {
    const { t } = useTranslation(['base']);
    const {
        files,
        fileFilter,
        searchQuery,
        searchInputRef,
        onSearchChange,
        onFilterClick,
        showUpload,
        uploading,
        dragOver,
        fileInputRef,
        onFileUpload,
        onDragOver,
        onDragLeave,
        onDrop,
        showCategories = true,
    } = props;

    return (
        <>
            {/* File Upload Section */}
            {showUpload && (
                <div className="flex-shrink-0 px-3 pt-3 dark:bg-card">
                    <label
                        className={cn(
                            "flex flex-col items-center justify-center border-2 border-dashed rounded-lg py-3 px-2 cursor-pointer transition-all",
                            uploading ? "pointer-events-none opacity-60 border-gray-300 dark:border-border dark:bg-card" : "",
                            dragOver ? "border-primary bg-primary/5" : "border-gray-300 hover:bg-gray-50 hover:border-primary dark:border-border dark:bg-card dark:hover:bg-accent dark:hover:border-primary"
                        )}
                        onDragOver={onDragOver}
                        onDragLeave={onDragLeave}
                        onDrop={onDrop}
                    >
                        {uploading ? (
                            <>
                                <Loader2 className="h-6 w-6 text-primary animate-spin mb-1" />
                                <span className="text-xs font-medium text-gray-600 dark:text-muted-foreground">{t('common.uploading', 'Uploading files...')}</span>
                            </>
                        ) : dragOver ? (
                            <>
                                <FileUp className="h-6 w-6 text-primary mb-1" />
                                <span className="text-xs font-semibold text-primary">{t('common.drop_files_here', 'Drop files here')}</span>
                            </>
                        ) : (
                            <>
                                <FileUp className="h-6 w-6 text-gray-400 dark:text-muted-foreground mb-1 group-hover:text-primary" />
                                <span className="text-xs font-semibold text-gray-600 dark:text-muted-foreground">{t('common.upload_files', 'Click to upload files')}</span>
                                <span className="text-[10px] text-gray-400 dark:text-muted-foreground">{t('common.multi_file_support', 'Supports multi-file upload')}</span>
                            </>
                        )}
                        <input
                            ref={fileInputRef}
                            type="file"
                            multiple
                            className="hidden"
                            accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.md,.json,.xml,.pptx,.ppt"
                            onChange={(e) => onFileUpload(e)}
                            disabled={uploading}
                        />
                    </label>
                </div>
            )}

            {/* Search Input */}
            <div className='sticky top-0 z-10 bg-white dark:bg-card py-2'>
                <div className="relative mb-2 px-0 pt-0 mx-2 ">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 dark:text-muted-foreground" />
                    <input
                        ref={searchInputRef}
                        type="text"
                        value={searchQuery}
                        onChange={onSearchChange}
                        placeholder="Search files..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-md border border-gray-300 dark:border-border bg-white dark:bg-secondary text-xs text-gray-900 dark:text-foreground placeholder:text-gray-400 dark:placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary"
                    />
                </div>

                {/* Category Filter Labels */}
                {showCategories && (
                    <div className="flex items-center gap-1 flex-wrap px-2">
                        {CATEGORIES.map((cat) => {
                            const count = cat.key === 'all'
                                ? files.length
                                : files.filter(f => getFileCategory(f.name) === cat.key).length;
                            const Icon = cat.icon;
                            return (
                                <Button
                                    key={cat.key}
                                    variant="ghost"
                                    onClick={() => onFilterClick(cat.key)}
                                    className={cn(
                                        "flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium h-8",
                                        fileFilter === cat.key && !searchQuery.trim()
                                            ? "bg-primary/10 text-primary"
                                            : "text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground"
                                    )}
                                >
                                    <Icon className="h-3.5 w-3.5" />
                                    <span>{cat.label}</span>
                                    <span className="text-[10px] opacity-60">({count})</span>
                                </Button>
                            );
                        })}
                    </div>
                )}
            </div>
        </>
    );
}

// ─── FileList (renders only the file rows) ────

export default function FileList(props: IFileListProps) {
    const { t } = useTranslation(['base']);
    const {
        loading,
        selectedFiles,
        isLocalStorage,
        filteredFiles,
        viewMode,
        onToggleViewMode,
        onToggleSelect,
        onDeleteFile,
        onOpenFile,
        onDownloadFile,
        onPreviewFile,
        wikiEnabled,
        wikiFiles,
    } = props;

    // Hover image preview state: one card for the whole list
    const [hoverPreview, setHoverPreview] = useState<IHoverPreviewState | null>(null);
    const hoverTimerRef = useRef<number | null>(null);

    const clearHoverPreview = () => {
        if (hoverTimerRef.current) {
            window.clearTimeout(hoverTimerRef.current);
            hoverTimerRef.current = null;
        }
        setHoverPreview(null);
    };

    const handleRowMouseEnter = (e: React.MouseEvent, item: FileEntry) => {
        if (!isImageFile(item.name)) return;
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        if (hoverTimerRef.current) {
            window.clearTimeout(hoverTimerRef.current);
        }
        hoverTimerRef.current = window.setTimeout(() => {
            setHoverPreview({ path: item.path, name: item.name, rect });
            hoverTimerRef.current = null;
        }, 300);
    };

    if (loading) {
        return (
            <div className="flex justify-center items-center py-12">
                <Loader2 className="animate-spin h-6 w-6 text-primary" />
            </div>
        );
    }

    if (filteredFiles.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-16 text-center px-3 dark:bg-card">
                <Inbox className="h-10 w-10 text-gray-300 dark:text-muted-foreground mb-2" />
                <span className="text-sm text-gray-500 dark:text-muted-foreground font-medium">{t('common.no_files', 'No files in this project')}</span>
                <span className="text-xs text-gray-400 dark:text-muted-foreground mt-1">{t('common.no_files_desc', 'Upload documents, excel tables, or slides.')}</span>
            </div>
        );
    }

    return (
        <>
            <div className="flex items-center justify-between mb-1.5 px-2">
                <div className="text-[10px] font-semibold text-gray-400 dark:text-muted-foreground uppercase tracking-wider">
                    {t('common.files', 'Files')} ({filteredFiles.length})
                </div>
                <button
                    onClick={onToggleViewMode}
                    className="p-0.5 rounded text-gray-400 hover:text-primary hover:bg-primary/8 transition-colors"
                    title={viewMode === 'list' ? 'Tree view' : 'List view'}
                >
                    {viewMode === 'list' ? <ListTree className="h-3.5 w-3.5" /> : <List className="h-3.5 w-3.5" />}
                </button>
            </div>
            <div className="space-y-0">
                {filteredFiles.map((item) => {
                    const isSelected = selectedFiles.has(item.path);
                    return (
                        <div
                            key={item.path}
                            onClick={() => onPreviewFile?.(item.path)}
                            onMouseEnter={(e) => handleRowMouseEnter(e, item)}
                            onMouseLeave={clearHoverPreview}
                            className={cn(
                                "group relative flex items-center px-2 py-1.5 border-b transition-all cursor-pointer",
                                isSelected ? "bg-primary/5 border-primary dark:bg-primary/10" : "border-gray-100 dark:border-border dark:bg-card hover:bg-gray-50 dark:hover:bg-accent"
                            )}
                        >
                            <div className="flex items-center gap-2 truncate min-w-0 flex-1">
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onToggleSelect(item.path);
                                    }}
                                    className={cn(
                                        "h-3.5 w-3.5 rounded border flex items-center justify-center flex-shrink-0 transition-colors cursor-pointer",
                                        isSelected
                                            ? "bg-primary border-primary"
                                            : "border-gray-300 dark:border-border bg-white dark:bg-card"
                                    )}
                                >
                                    {isSelected && <Check className="h-2.5 w-2.5 text-white stroke-[3]" />}
                                </button>
                                <FileIcon filename={item.name} className={cn("h-4 w-4 flex-shrink-0", !isSelected && "opacity-80")} />
                                <div className="flex items-baseline gap-1.5 truncate min-w-0">
                                    <span title={item.name} className="text-xs font-medium text-gray-700 dark:text-muted-foreground truncate">{item.name}</span>
                                    <span className="text-[10px] text-gray-400 dark:text-muted-foreground flex-shrink-0">{formatBytes(item.size)}</span>
                                    {wikiEnabled && wikiFiles?.has(item.path) && (
                                        <span className="text-[9px] px-1 py-0 rounded font-medium flex-shrink-0 text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-950">
                                            ✓ Wiki
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center rounded gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-white dark:bg-card">
                                {isLocalStorage && (
                                    <button
                                        onClick={(e) => onOpenFile(item.path, e)}
                                        className="p-1 text-gray-400 dark:text-muted-foreground hover:text-primary rounded hover:bg-gray-100 dark:hover:bg-accent transition-colors"
                                    >
                                        <ExternalLink className="h-3.5 w-3.5" />
                                    </button>
                                )}
                                <button
                                    onClick={(e) => onDownloadFile(item.path, e)}
                                    className="p-1 text-gray-400 dark:text-muted-foreground hover:text-primary rounded hover:bg-gray-100 dark:hover:bg-accent transition-colors"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                </button>
                                <button
                                    onClick={(e) => onDeleteFile(item.path, e)}
                                    className="p-1 text-gray-400 dark:text-muted-foreground hover:text-red-500 rounded hover:bg-gray-100 dark:hover:bg-accent transition-colors"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </div>
                    );
                })}
            </div>
            <ImageHoverCard preview={hoverPreview} />
        </>
    );
}