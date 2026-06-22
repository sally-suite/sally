import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
    FolderOpen,
    Trash2,
    Loader2,
    FileText,
    Check,
    Inbox,
    FileUp,
    Image,
    Code,
    FileSpreadsheet,
    Search,
    ExternalLink,
} from "lucide-react";
import { Button } from "chat-list/components/ui/button";
import Tooltip from 'chat-list/components/tooltip';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import { getProjectFileService, FileEntry } from 'chat-list/service/file';
import useChatState from 'chat-list/hook/useChatState';
import { useAlert } from 'chat-list/components/ui/use-alert';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import api from '@api/index';

type FileCategory = 'all' | 'image' | 'code' | 'excel' | 'word' | 'pdf';

interface IFileListViewerProps {
    className?: string;
    hideUpload?: boolean;
    hideHeader?: boolean;
    title?: string;
}

const CATEGORIES: { key: FileCategory; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'all', label: 'All', icon: FolderOpen },
    { key: 'image', label: 'Image', icon: Image },
    { key: 'code', label: 'Code', icon: Code },
    { key: 'excel', label: 'Excel', icon: FileSpreadsheet },
    { key: 'word', label: 'Word', icon: FileText },
    { key: 'pdf', label: 'PDF', icon: FileText },
];

export default function FileListViewer(props: IFileListViewerProps) {
    const { className, hideUpload, hideHeader, title } = props;
    const { t } = useTranslation(['base']);
    const { setText, currentProject, setDataContext } = useChatState();
    const { showAlert } = useAlert();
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

    // Helper to format file size
    const formatBytes = (bytes?: number, decimals = 2) => {
        if (!bytes) return '0 Bytes';
        const k = 1024;
        const dm = decimals < 0 ? 0 : decimals;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
    };

    // Categorize a file by its extension
    const getFileCategory = (filename: string): FileCategory => {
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
        return 'word'; // txt, md, log etc. default to word group
    };

    // Map file extensions to icons
    const getFileIcon = (filename: string) => {
        const ext = filename.split('.').pop()?.toLowerCase() || '';
        const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'];
        const codeExts = ['js', 'ts', 'jsx', 'tsx', 'py', 'java', 'c', 'cpp', 'h', 'hpp', 'cs', 'go', 'rs', 'rb', 'php', 'swift', 'kt', 'scala', 'sh', 'bash', 'zsh', 'ps1', 'bat', 'sql', 'html', 'css', 'scss', 'less', 'vue', 'svelte', 'gradle', 'cmake', 'makefile'];
        const dataExts = ['json', 'xml', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf'];
        const excelExts = ['xls', 'xlsx', 'csv'];

        if (imageExts.includes(ext)) return Image;
        if (codeExts.includes(ext) || dataExts.includes(ext)) return Code;
        if (excelExts.includes(ext)) return FileSpreadsheet;
        return FileText;
    };

    // Filtered files based on selected category and search query
    const filteredFiles = useMemo(() => {
        let result = files;
        // Apply category filter
        if (fileFilter !== 'all') {
            result = result.filter(f => getFileCategory(f.name) === fileFilter);
        }
        // Apply search query filter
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
        // Text & code files
        'txt', 'md', 'json', 'xml', 'yaml', 'yml', 'log', 'ini', 'cfg', 'conf',
        'js', 'ts', 'jsx', 'tsx', 'py', 'java', 'c', 'cpp', 'h', 'hpp', 'cs', 'go', 'rs',
        'rb', 'php', 'swift', 'kt', 'scala', 'sh', 'bash', 'zsh', 'ps1', 'bat',
        'sql', 'html', 'css', 'scss', 'less', 'vue', 'svelte',
        'toml', 'gradle', 'cmake', 'makefile',
        // Word documents
        'doc', 'docx',
        // Excel files
        'xls', 'xlsx', 'csv',
        // PDF
        'pdf',
        // Images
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
            // Read dir recursively. Using recursive: true to show all project files.
            const list = await service.readDir('/', { recursive: true });
            // Filter out directory entries, show files only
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
        if (!currentProject?.id || !isLocalStorage) return;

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
                await service.writeBinary(`/${file.name}`, blob);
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
        e.stopPropagation();
        if (!currentProject?.id || !isLocalStorage) return;

        try {
            await api.fileOpen({
                projectId: currentProject.id,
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

    // Build a context string that includes the project root path
    // so the LLM knows the absolute location of selected files.
    const buildDataContext = (paths: string[]): string => {
        const rootLine = currentProject?.path
            ? `Project root: ${currentProject.path}`
            : '';
        if (paths.length === 0) return rootLine;
        const fileLines = paths.map(p => `- ${p}`).join('\n');
        return rootLine
            ? `${rootLine}\nSelected files:\n${fileLines}`
            : `Selected files:\n${fileLines}`;
    };

    const buildTextContext = (paths: string[]): string => {
        const rootLine = currentProject?.path
            ? `Project root: ${currentProject.path}\n`
            : '';
        if (paths.length === 0) return '';
        return rootLine + paths.join('\n');
    };

    const toggleFileSelection = (path: string) => {
        const updated = new Set(selectedFiles);
        if (updated.has(path)) {
            updated.delete(path);
        } else {
            updated.add(path);
        }
        const list = Array.from(updated).join(',')
        setDataContext?.(buildDataContext(Array.from(updated)))
        setSelectedFiles(updated);
    };

    const onConfirmSelection = async () => {
        const selectedList = Array.from(selectedFiles);
        const service = getProjectFileService();

        if (service && selectedList.length > 0) {
            setText?.(buildTextContext(selectedList));
        }

        window.dispatchEvent(new CustomEvent('project_files_selected', {
            detail: {
                project: currentProject,
                files: selectedList
            }
        }));
    };

    const showUpload = !hideUpload //&& !isLocalStorage;

    return (
        <div className={cn("flex flex-col flex-1 overflow-hidden dark:bg-black", className)}>
            {/* Header */}
            {!hideHeader && (
                <div className="flex items-center justify-between px-2 py-2 border-b dark:border-slate-800 shrink-0">
                    <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-gray-800 dark:text-slate-100">
                            {title || t('common.files', 'Files')}
                        </span>
                        {currentProject && (
                            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-primary/8 text-primary text-[10px] font-medium">
                                <FolderOpen className="h-2.5 w-2.5" />
                                {currentProject.name}
                            </span>
                        )}
                    </div>
                </div>
            )}

            {currentProject ? (
                <div className="flex flex-col flex-1 overflow-hidden">

                    {/* File List Section */}
                    <div className="flex-1 overflow-y-auto min-h-0 dark:bg-black">
                        {/* File Upload Section */}
                        {showUpload && (
                            <div className="flex-shrink-0 px-3 pt-3 dark:bg-black">
                                <label
                                    className={cn(
                                        "flex flex-col items-center justify-center border-2 border-dashed rounded-lg py-3 px-2 cursor-pointer transition-all",
                                        uploading ? "pointer-events-none opacity-60 border-gray-300 dark:border-slate-700 dark:bg-black" : "",
                                        dragOver ? "border-primary bg-primary/5" : "border-gray-300 hover:bg-gray-50 hover:border-primary dark:border-slate-700 dark:bg-black dark:hover:bg-slate-800 dark:hover:border-primary"
                                    )}
                                    onDragOver={handleDragOver}
                                    onDragLeave={handleDragLeave}
                                    onDrop={handleDrop}
                                >
                                    {uploading ? (
                                        <>
                                            <Loader2 className="h-6 w-6 text-primary animate-spin mb-1" />
                                            <span className="text-xs font-medium text-gray-600 dark:text-slate-400">{t('common.uploading', 'Uploading files...')}</span>
                                        </>
                                    ) : dragOver ? (
                                        <>
                                            <FileUp className="h-6 w-6 text-primary mb-1" />
                                            <span className="text-xs font-semibold text-primary">{t('common.drop_files_here', 'Drop files here')}</span>
                                        </>
                                    ) : (
                                        <>
                                            <FileUp className="h-6 w-6 text-gray-400 dark:text-slate-500 mb-1 group-hover:text-primary" />
                                            <span className="text-xs font-semibold text-gray-600 dark:text-slate-400">{t('common.upload_files', 'Click to upload files')}</span>
                                            <span className="text-[10px] text-gray-400 dark:text-slate-500">{t('common.multi_file_support', 'Supports multi-file upload')}</span>
                                        </>
                                    )}
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        multiple
                                        className="hidden"
                                        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.md,.json,.xml"
                                        onChange={(e) => handleFileUpload(e)}
                                        disabled={uploading}
                                    />
                                </label>
                            </div>
                        )}

                        {/* Search Input */}
                        <div className='sticky top-0 z-10 bg-white dark:bg-black py-2'>
                            <div className="relative mb-2 px-0 pt-0 mx-2 ">
                                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />
                                <input
                                    ref={searchInputRef}
                                    type="text"
                                    value={searchQuery}
                                    onChange={handleSearchChange}
                                    placeholder="Search files..."
                                    className="w-full pl-8 pr-3 py-1.5 rounded-md border border-gray-300 dark:border-slate-700 bg-white dark:bg-black text-xs text-gray-900 dark:text-slate-100 placeholder:text-gray-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary"
                                />
                            </div>

                            {/* Category Filter Labels */}
                            <div className="flex items-center gap-1 flex-wrap px-2">
                                {CATEGORIES.map((cat) => {
                                    const count = cat.key === 'all'
                                        ? files.length
                                        : files.filter(f => getFileCategory(f.name) === cat.key).length;
                                    const Icon = cat.icon;
                                    return (
                                        <button
                                            key={cat.key}
                                            onClick={() => handleFilterClick(cat.key)}
                                            className={cn(
                                                "flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors",
                                                fileFilter === cat.key && !searchQuery.trim()
                                                    ? "bg-primary/10 text-primary"
                                                    : "text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                                            )}
                                        >
                                            <Icon className="h-3.5 w-3.5" />
                                            <span>{cat.label}</span>
                                            <span className="text-[10px] opacity-60">({count})</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                        <div className="text-[10px] font-semibold text-gray-400 dark:text-slate-500 uppercase tracking-wider mb-1.5 px-2">
                            {t('common.files', 'Files')} ({filteredFiles.length})
                        </div>

                        {loading ? (
                            <div className="flex justify-center items-center py-12">
                                <Loader2 className="animate-spin h-6 w-6 text-primary" />
                            </div>
                        ) : filteredFiles.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-16 text-center px-3 dark:bg-black">
                                <Inbox className="h-10 w-10 text-gray-300 dark:text-slate-600 mb-2" />
                                <span className="text-sm text-gray-500 dark:text-slate-400 font-medium">{t('common.no_files', 'No files in this project')}</span>
                                <span className="text-xs text-gray-400 dark:text-slate-500 mt-1">{t('common.no_files_desc', 'Upload documents, excel tables, or slides.')}</span>
                            </div>
                        ) : (
                            <div className="space-y-0">
                                {filteredFiles.map((item) => {
                                    const isSelected = selectedFiles.has(item.path);
                                    return (
                                        <div
                                            key={item.path}
                                            onClick={() => toggleFileSelection(item.path)}
                                            className={cn(
                                                "flex items-center justify-between px-2 py-1.5 border-b transition-all cursor-pointer",
                                                isSelected ? "bg-primary/5 border-primary dark:bg-primary/10" : "border-gray-100 dark:border-slate-800 dark:bg-black hover:bg-gray-50 dark:hover:bg-slate-800"
                                            )}
                                        >
                                            <div className="flex items-center gap-2 truncate mr-2 min-w-0">
                                                <input
                                                    type="checkbox"
                                                    checked={isSelected}
                                                    onChange={(e) => {
                                                        e.stopPropagation();
                                                        toggleFileSelection(item.path);
                                                    }}
                                                    className="h-3.5 w-3.5 rounded border-gray-300 dark:border-slate-600 dark:bg-slate-900 text-primary focus:ring-primary cursor-pointer flex-shrink-0"
                                                />
                                                {(() => {
                                                    const Icon = getFileIcon(item.name);
                                                    return <Icon className={cn("h-3.5 w-3.5 flex-shrink-0", isSelected ? "text-primary" : "text-gray-400 dark:text-slate-500")} />;
                                                })()}
                                                <div className="flex items-baseline gap-1.5 truncate min-w-0">
                                                    <Tooltip tip={item.name}>
                                                        <span className="text-xs font-medium text-gray-700 dark:text-slate-400 truncate">{item.name}</span>
                                                    </Tooltip>
                                                    <span className="text-[10px] text-gray-400 dark:text-slate-500 flex-shrink-0">{formatBytes(item.size)}</span>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-0.5 flex-shrink-0">
                                                {isLocalStorage && (
                                                    <Tooltip tip={t('common.open_file', 'Open file')}>
                                                        <button
                                                            onClick={(e) => handleOpenFile(item.path, e)}
                                                            className="p-1 text-gray-400 dark:text-slate-500 hover:text-primary rounded hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                                                        >
                                                            <ExternalLink className="h-3.5 w-3.5" />
                                                        </button>
                                                    </Tooltip>
                                                )}
                                                <button
                                                    onClick={(e) => handleDeleteFile(item.path, e)}
                                                    className="p-1 text-gray-400 dark:text-slate-500 hover:text-red-500 rounded hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Footer Selected Action */}
                    {selectedFiles.size > 0 && (
                        <div className="flex-shrink-0 py-2 px-3 border-t dark:border-slate-800 space-y-1.5 dark:bg-black">
                            <div className="text-xs text-gray-500 dark:text-slate-400 font-medium">
                                {t('common.selected_count', 'Selected {{count}} files', { count: selectedFiles.size })}
                            </div>
                            <div className="flex gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="flex-1 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                    onClick={() => setSelectedFiles(new Set())}
                                >
                                    {t('common.clear', 'Clear')}
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center flex-1 text-center py-20 dark:bg-black">
                    <FolderOpen className="h-12 w-12 text-gray-300 dark:text-slate-600 mb-2" />
                    <span className="text-sm text-gray-500 dark:text-slate-400 font-semibold">{t('common.no_active_project', 'No Active Project')}</span>
                    <span className="text-xs text-gray-400 dark:text-slate-500 mt-1 max-w-[200px]">
                        {t('common.select_project_first_desc', 'Please choose or create a project from the project selector first.')}
                    </span>
                </div>
            )}
        </div>
    );
}