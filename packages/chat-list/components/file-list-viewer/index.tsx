import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { FolderOpen } from "lucide-react";
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import { getProjectFileService, FileEntry } from 'chat-list/service/file';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { DataContextItem } from 'chat-list/types/plugin';
import { useAlert } from 'chat-list/components/ui/use-alert';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import api from '@api/index';
import {
    WorkspaceSplitColumnHeader,
    workspaceSplitColumnTitleClass,
} from 'chat-list/components/workspace-split-column-header';
import FileList, { FileListHeader } from './file-list';
import FileTree from './file-tree';

type FileCategory = 'all' | 'image' | 'code' | 'excel' | 'word' | 'pdf';
type ViewMode = 'list' | 'tree';

interface IFileListViewerProps {
    className?: string;
    hideUpload?: boolean;
    hideHeader?: boolean;
    title?: string;
    onPreviewFile?: (path: string) => void;
    /** Called when the viewer should be closed (e.g. after adding files to chat) */
    onClose?: () => void;
    /** Path of the file currently being loaded for preview (shows a spinner on the tree node) */
    previewLoadingPath?: string | null;
    /** Close the host after files are added. The base viewer already closes via onClose. */
    closeOnAdd?: boolean;
}

// ─── helper functions ────────────────────────────────────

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

export default function FileListViewer(props: IFileListViewerProps) {
    const { className, hideUpload, hideHeader, title, onClose, previewLoadingPath } = props;
    const { t } = useTranslation(['base']);
    const currentProject = useProjectStore((s) => s.currentProject);
    const mergeDataContextItems = useComposerStore((s) => s.mergeDataContextItems);
    const removeDataContextItemByType = useComposerStore((s) => s.removeDataContextItemByType);
    const { showAlert } = useAlert();
    const [viewMode, setViewMode] = useState<ViewMode>('list');
    const [files, setFiles] = useState<FileEntry[]>([]);
    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
    const [dragOver, setDragOver] = useState(false);
    const [fileFilter, setFileFilter] = useState<FileCategory>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const fileInputRef = useRef<HTMLInputElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const refreshTimerRef = useRef<number | null>(null);

    // Determine if the current project uses local filesystem storage
    const isLocalStorage = useMemo(() => {
        return currentProject?.storage === 'local';
    }, [currentProject?.storage]);

    // Filtered files based on selected category and search query
    const filteredFiles = useMemo(() => {
        let result = files;
        if (fileFilter !== 'all') {
            result = result.filter(f => getFileCategory(f.name) === fileFilter);
        }
        if (searchQuery.trim()) {
            const q = searchQuery.trim().toLowerCase();
            result = result.filter(f => f.name.toLowerCase().includes(q));
        }
        return result;
    }, [files, fileFilter, searchQuery]);

    const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setSearchQuery(e.target.value);
        if (e.target.value.trim()) {
            setFileFilter('all');
        }
    };

    const handleFilterClick = (key: FileCategory) => {
        setFileFilter(key);
        setSearchQuery('');
    };

    // Allowed file extensions for upload validation
    const ALLOWED_EXTENSIONS = new Set([
        'txt', 'md', 'json', 'xml', 'yaml', 'yml', 'log', 'ini', 'cfg', 'conf',
        'js', 'ts', 'jsx', 'tsx', 'py', 'java', 'c', 'cpp', 'h', 'hpp', 'cs', 'go', 'rs',
        'rb', 'php', 'swift', 'kt', 'scala', 'sh', 'bash', 'zsh', 'ps1', 'bat',
        'sql', 'html', 'css', 'scss', 'less', 'vue', 'svelte',
        'toml', 'gradle', 'cmake', 'makefile',
        'doc', 'docx',
        'xls', 'xlsx', 'csv',
        'pdf',
        'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico',
    ]);

    const isAllowedFile = (file: File): boolean => {
        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        if (ALLOWED_EXTENSIONS.has(ext)) return true;
        if (file.type.startsWith('text/') || file.type.startsWith('image/')) return true;
        if (file.type === 'application/pdf' || file.type.includes('wordprocessingml') || file.type === 'application/msword') return true;
        if (file.type === 'application/vnd.ms-excel' || file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || file.type === 'text/csv') return true;
        return false;
    };

    const loadFiles = useCallback(async (showLoading = true) => {
        const service = getProjectFileService();
        if (!service) {
            setFiles([]);
            return;
        }
        if (showLoading) setLoading(true);
        try {
            const list = await service.readDir('/', { recursive: true });
            setFiles(list.filter(f => !f.isDirectory) || []);
        } catch (error) {
            console.error('Failed to read files:', error);
            setFiles([]);
        } finally {
            if (showLoading) setLoading(false);
        }
    }, []);

    // Load files when currentProject changes
    useEffect(() => {
        if (currentProject) {
            loadFiles();
        } else {
            setFiles([]);
        }
        setSelectedFiles(new Set());
        setFileFilter('all');
        setSearchQuery('');
    }, [currentProject, loadFiles]);

    useEffect(() => {
        if (typeof currentProject?.id == 'undefined' || !isLocalStorage) return;

        const watchUrl = `${SHEET_CHAT_SITE || ''}/api/file/watch?projectId=${encodeURIComponent(currentProject.id)}`;
        const source = new EventSource(watchUrl);

        const scheduleRefresh = () => {
            if (refreshTimerRef.current) {
                window.clearTimeout(refreshTimerRef.current);
            }
            refreshTimerRef.current = window.setTimeout(() => {
                loadFiles(false);
                refreshTimerRef.current = null;
            }, 300);
        };

        source.addEventListener('change', scheduleRefresh);
        source.onerror = (error) => {
            console.warn('Project file watcher disconnected:', error);
        };

        return () => {
            source.removeEventListener('change', scheduleRefresh);
            source.close();
            if (refreshTimerRef.current) {
                window.clearTimeout(refreshTimerRef.current);
                refreshTimerRef.current = null;
            }
        };
    }, [currentProject?.id, isLocalStorage, loadFiles]);

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement> | { target: { files: FileList | null } }) => {
        const service = getProjectFileService();
        if (!service || !e.target.files) return;

        setUploading(true);
        setDragOver(false);
        try {
            const fileList = Array.from(e.target.files);
            const allowedFiles = fileList.filter(isAllowedFile);
            const rejectedCount = fileList.length - allowedFiles.length;

            if (rejectedCount > 0) {
                showAlert({
                    title: t('common.file_type_not_allowed', 'File type not allowed'),
                    description: t('common.video_files_not_supported', '{{count}} file(s) were skipped. Only text files, Word documents, PDFs, and images are allowed.', { count: rejectedCount }),
                    confirmText: t('common.got_it', 'Got it'),
                });
            }

            for (const file of allowedFiles) {
                const blob = new Blob([file], { type: file.type });
                await service.writeBinary(`${file.name}`, blob);
            }
            await loadFiles();
        } catch (error) {
            console.error('File upload failed:', error);
        } finally {
            setUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setDragOver(true);
    };

    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setDragOver(false);
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        handleFileUpload({ target: { files: e.dataTransfer.files } });
    };

    const handleDeleteFile = async (path: string, e: React.MouseEvent) => {
        e.stopPropagation();
        const service = getProjectFileService();
        if (!service) return;

        showAlert({
            title: t('common.delete_file', 'Delete File'),
            description: t('common.confirm_delete_file', 'Are you sure you want to delete this file?'),
            confirmText: t('common.delete', 'Delete'),
            cancelText: t('common.cancel', 'Cancel'),
            onConfirm: async () => {
                try {
                    await service.deleteFile(path);
                    if (selectedFiles.has(path)) {
                        const updated = new Set(selectedFiles);
                        updated.delete(path);
                        setSelectedFiles(updated);
                    }
                    await loadFiles();
                } catch (error) {
                    console.error('Failed to delete file:', error);
                }
            },
        });
    };

    const handleOpenFile = async (path: string, e: React.MouseEvent) => {
        console.log('handleOpenFile')
        e.stopPropagation();
        if (!isLocalStorage) return;

        try {
            await api.fileOpen({
                projectId: currentProject?.id,
                filePath: path,
            });
        } catch (error) {
            console.error('Failed to open file:', error);
            showAlert({
                title: t('common.open_file_failed', 'Open File Failed'),
                description: t('common.open_file_failed_desc', 'Unable to open this file with the system default application.'),
                confirmText: t('common.got_it', 'Got it'),
            });
        }
    };

    const handleDownloadFile = async (path: string, e: React.MouseEvent) => {
        e.stopPropagation();
        const service = getProjectFileService();
        if (!service) return;

        try {
            // Read the file content as a Blob via the file service API
            const blob = await service.readBlob(path);
            const fileName = path.split('/').pop() || path;

            // Create an object URL and simulate a download link click
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        } catch (error) {
            console.error('Failed to download file:', error);
            showAlert({
                title: t('common.download_file_failed', 'Download File Failed'),
                description: t('common.download_file_failed_desc', 'Unable to download this file.'),
                confirmText: t('common.got_it', 'Got it'),
            });
        }
    };

    const buildDataContext = (paths: string[]): DataContextItem[] => {
        return paths.map(path => ({
            type: 'file',
            data: { path, name: path.split('/').pop() || path },
            hint: `The following project file is being referenced: ${path}. You can read it using file tools.`
        }));
    };

    const toggleFileSelection = (path: string) => {
        const updated = new Set(selectedFiles);
        if (updated.has(path)) {
            updated.delete(path);
        } else {
            updated.add(path);
        }
        setSelectedFiles(updated);
    };

    // Add selected files to chat context (explicit user action)
    const handleAddToChat = () => {
        if (selectedFiles.size === 0) return;
        const items = buildDataContext(Array.from(selectedFiles));
        if (items.length > 0) {
            mergeDataContextItems?.(items);
        } else {
            removeDataContextItemByType?.('file');
        }
        setSelectedFiles(new Set());
        // Close the containing panel/sheet after adding files to chat
        onClose?.();
    };

    const handleClearSelection = () => {
        setSelectedFiles(new Set());
        removeDataContextItemByType?.('file');
    };


    const showUpload = !hideUpload;

    return (
        <div className={cn("flex flex-col flex-1 overflow-hidden dark:bg-card", className)}>
            {/* Header */}
            {!hideHeader && (
                <WorkspaceSplitColumnHeader className="justify-between">
                    <div className="flex items-center gap-2">
                        <span className={workspaceSplitColumnTitleClass}>
                            {title || t('common.files', 'Files')}
                        </span>
                        {currentProject && (
                            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-primary/8 text-primary text-[10px] font-medium">
                                <FolderOpen className="h-2.5 w-2.5" />
                                {currentProject.name}
                            </span>
                        )}
                    </div>
                </WorkspaceSplitColumnHeader>
            )}

            {currentProject ? (
                <div className="flex flex-col flex-1 overflow-auto">
                    {/* Shared: upload + search + filter */}
                    <FileListHeader
                        files={files}
                        fileFilter={fileFilter}
                        searchQuery={searchQuery}
                        searchInputRef={searchInputRef}
                        onSearchChange={handleSearchChange}
                        onFilterClick={handleFilterClick}
                        showUpload={showUpload}
                        uploading={uploading}
                        dragOver={dragOver}
                        fileInputRef={fileInputRef}
                        onFileUpload={handleFileUpload}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                    />

                    {/* Content: list or tree */}
                    <div className=" min-h-0 dark:bg-card ">
                        {viewMode === 'list' ? (
                            <FileList
                                files={files}
                                loading={loading}
                                selectedFiles={selectedFiles}
                                isLocalStorage={isLocalStorage}
                                filteredFiles={filteredFiles}
                                viewMode={viewMode}
                                onToggleViewMode={() => setViewMode(m => m === 'list' ? 'tree' : 'list')}
                                onToggleSelect={toggleFileSelection}
                                onDeleteFile={handleDeleteFile}
                                onOpenFile={handleOpenFile}
                                onDownloadFile={handleDownloadFile}
                                previewLoadingPath={previewLoadingPath}
                            />
                        ) : (
                            <FileTree
                                isLocalStorage={isLocalStorage}
                                selectedFiles={selectedFiles}
                                fileFilter={fileFilter}
                                searchQuery={searchQuery}
                                onToggleSelect={toggleFileSelection}
                                onDeleteFile={handleDeleteFile}
                                onOpenFile={handleOpenFile}
                                onDownloadFile={handleDownloadFile}
                                viewMode={viewMode}
                                onToggleViewMode={() => setViewMode(m => m === 'list' ? 'tree' : 'list')}
                            />
                        )}
                    </div>
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center flex-1 text-center py-20 dark:bg-card">
                    <FolderOpen className="h-12 w-12 text-gray-300 dark:text-muted-foreground mb-2" />
                    <span className="text-sm text-gray-500 dark:text-muted-foreground font-semibold">{t('common.no_active_project', 'No Active Project')}</span>
                    <span className="text-xs text-gray-400 dark:text-muted-foreground mt-1 max-w-[200px]">
                        {t('common.select_project_first_desc', 'Please choose or create a project from the project selector first.')}
                    </span>
                </div>
            )}

            {/* Footer Selected Action */}
            {selectedFiles.size > 0 && (
                <div className="flex-shrink-0 py-2 px-3 border-t dark:border-border space-y-1.5 dark:bg-card">
                    <div className="text-xs text-gray-500 dark:text-muted-foreground font-medium">
                        {t('common.selected_count', 'Selected {{count}} files', { count: selectedFiles.size })}
                    </div>
                    <div className="flex gap-2">
                        <button
                            onClick={handleAddToChat}
                            className="flex-1 px-3 py-1.5 text-xs font-medium rounded-md border border-transparent bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                        >
                            {t('common.add_to_chat', 'Add to chat')}
                        </button>
                        <button
                            onClick={handleClearSelection}
                            className="flex-1 px-3 py-1.5 text-xs font-medium rounded-md border border-gray-300 dark:border-border text-gray-700 dark:text-foreground hover:bg-gray-100 dark:hover:bg-accent transition-colors"
                        >
                            {t('common.cancel', 'Cancel')}
                        </button>
                        {/* <button
                                    onClick={() => handleBatchDelete()}
                                    className="flex-1 px-3 py-1.5 text-xs font-medium rounded-md border border-transparent bg-red-600 text-white hover:bg-red-700 transition-colors"
                                >
                                    {t('common.delete_selected', 'Delete')} ({selectedFiles.size})
                                </button> */}
                    </div>
                </div>
            )}
        </div>
    );
}