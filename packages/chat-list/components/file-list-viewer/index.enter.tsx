import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { FolderOpen, X, Trash2, Settings, BookOpen, Loader2 } from "lucide-react";
import { Button } from 'chat-list/components/ui/button';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import { getProjectFileService, FileEntry } from 'chat-list/service/file';
import useChatState from 'chat-list/hook/useChatState';
import { DataContextItem } from 'chat-list/types/plugin';
import { useAlert } from 'chat-list/components/ui/use-alert';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import { getToken } from 'chat-list/local/local';
import { downloadDesktopFileViaTransit, fetchDesktopFileBlob } from 'chat-list/service/relay-scope';
import { isNativeShell, saveOrShareFile } from 'chat-list/native-bridge';
import api from '@api/index';
import { FileListHeader } from './file-list';
import FileTree from './file-tree';
import ImageGrid from './image-grid';
import { isImageFile } from './image-preview';
import WikiTab from './wiki-tab';
import EnterpriseProjectSettingsDialog from 'chat-list/components/project-settings-dialog/index';
import DocumentShareSettingsEnter from 'chat-list/components/document-share-settings/index';

type FileCategory = 'all' | 'image' | 'code' | 'excel' | 'word' | 'slide' | 'pdf';

interface IFileListViewerProps {
    className?: string;
    hideUpload?: boolean;
    hideHeader?: boolean;
    title?: string;
    onPreviewFile?: (path: string) => void;
    onClose?: () => void;
    /** Path of the file currently being loaded for preview (shows a spinner on the tree node) */
    previewLoadingPath?: string | null;
    /** Close the host (dialog) after files are added to chat. Sidebar leaves this off. */
    closeOnAdd?: boolean;
    /** Pick mode: report selected file paths to the caller instead of adding them to chat context */
    onPickFiles?: (paths: string[]) => void;
    /** Pick mode only: restrict the list to image files */
    imageOnly?: boolean;
    /** Pick mode only: confirm button label */
    confirmLabel?: string;
}

// ─── helper functions ────────────────────────────────────

function getFileCategory(filename: string): FileCategory {
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'];
    const codeExts = ['js', 'ts', 'jsx', 'tsx', 'py', 'java', 'c', 'cpp', 'h', 'hpp', 'cs', 'go', 'rs', 'rb', 'php', 'swift', 'kt', 'scala', 'sh', 'bash', 'zsh', 'ps1', 'bat', 'sql', 'html', 'css', 'scss', 'less', 'vue', 'svelte', 'gradle', 'cmake', 'makefile'];
    const dataExts = ['json', 'xml', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf'];
    const wordExts = ['doc', 'docx'];
    const excelExts = ['xls', 'xlsx', 'csv'];
    const slideExts = ['ppt', 'pptx', 'pptm', 'pps', 'ppsx', 'odp'];
    const pdfExts = ['pdf'];

    if (imageExts.includes(ext)) return 'image';
    if (codeExts.includes(ext) || dataExts.includes(ext)) return 'code';
    if (excelExts.includes(ext)) return 'excel';
    if (wordExts.includes(ext)) return 'word';
    if (slideExts.includes(ext)) return 'slide';
    if (pdfExts.includes(ext)) return 'pdf';
    return 'word';
}

// ─── Polling interval (ms) ────────────────────────────────
const POLL_INTERVAL = 500;

export default function FileListViewer(props: IFileListViewerProps) {
    const { className, hideUpload, hideHeader, title, onPreviewFile, onClose, previewLoadingPath, closeOnAdd, onPickFiles, imageOnly, confirmLabel } = props;
    const { t } = useTranslation(['base']);
    const { currentProject, mergeDataContextItems, removeDataContextItemByType, setProjects, setCurrentProject, loadProjects } = useChatState() as any;
    const { showAlert } = useAlert();
    const [activeTab, setActiveTab] = useState<'files' | 'wiki'>('files');
    const [files, setFiles] = useState<FileEntry[]>([]);
    // Selected wiki page paths (relative to wiki/) for "Add to chat"
    const [selectedWikiPages, setSelectedWikiPages] = useState<Set<string>>(new Set());
    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
    // Folder paths checked via folder checkboxes (reported by FileTree)
    const [selectedFolderPaths, setSelectedFolderPaths] = useState<string[]>([]);
    // Resolved focus directory reported by FileTree (upload target)
    const [focusDir, setFocusDir] = useState<string>('/');
    // Incremented to ask FileTree to refresh itself (e.g. after upload)
    const [treeRefreshSignal, setTreeRefreshSignal] = useState(0);
    const [dragOver, setDragOver] = useState(false);
    // Path of the file currently being downloaded (drives the spinner on its tree node)
    const [downloadingPath, setDownloadingPath] = useState<string | null>(null);
    const [fileFilter, setFileFilter] = useState<FileCategory>('all');
    const [searchQuery, setSearchQuery] = useState('');
    // Sort settings for the tree view (key: name / time, direction asc / desc)
    const [sortKey, setSortKey] = useState<'name' | 'time'>('name');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
    const [shareDialogOpen, setShareDialogOpen] = useState(false);
    const [shareTarget, setShareTarget] = useState<{ path: string; name: string } | null>(null);
    const handleSortChange = useCallback((key: 'name' | 'time', order: 'asc' | 'desc') => {
        setSortKey(key);
        setSortOrder(order);
    }, []);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const refreshTimerRef = useRef<number | null>(null);
    // 加载项目文件列表
    const loadProjectFiles = useCallback(async (showLoading = true) => {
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

    const loadFiles = useCallback(async (showLoading = true) => {
        await loadProjectFiles(showLoading);
    }, [loadProjectFiles]);

    // Determine if the current project uses local filesystem storage
    const isLocalStorage = useMemo(() => {
        return currentProject?.storage === 'local';
    }, [currentProject?.storage]);

    const isProjectOwner = useMemo(() => {
        const accessRole = currentProject?.accessRole as string | undefined;
        const shared = currentProject?.shared as boolean | undefined;
        return (
            accessRole === 'owner' ||
            (shared !== true && accessRole !== 'editor' && accessRole !== 'viewer')
        );
    }, [currentProject?.accessRole, currentProject?.shared]);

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
        'ppt', 'pptx', 'pptm', 'pps', 'ppsx',
        'pdf',
        'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico',
    ]);

    const isAllowedFile = (file: File): boolean => {
        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        if (ALLOWED_EXTENSIONS.has(ext)) return true;
        if (file.type.startsWith('text/') || file.type.startsWith('image/')) return true;
        if (file.type === 'application/pdf' || file.type.includes('wordprocessingml') || file.type === 'application/msword') return true;
        if (file.type === 'application/vnd.ms-excel' || file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || file.type === 'text/csv') return true;
        if (
            file.type === 'application/vnd.ms-powerpoint' ||
            file.type === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
            file.type === 'application/vnd.ms-powerpoint.presentation.macroEnabled.12' ||
            file.type.includes('presentationml')
        ) return true;
        return false;
    };

    // Load files when currentProject changes
    useEffect(() => {
        if (currentProject) {
            loadProjectFiles();
        } else {
            setFiles([]);
        }
        setSelectedFiles(new Set());
        setSelectedFolderPaths([]);
        setSelectedWikiPages(new Set());
        setActiveTab('files');
        setFileFilter('all');
        setSearchQuery('');
    }, [currentProject?.id, loadProjectFiles]);

    useEffect(() => {
        // 云端项目（客户端双后端模式）不走本地 desk server 的文件监听
        // 「我的电脑」（desktop）项目：文件树在桌面端机器上，其 projectId 是桌面侧 id，
        // 拿它去订阅企业服的 /api/file/watch 只会串到同号的无关企业项目上，必须跳过。
        if (
            typeof currentProject?.id == 'undefined'
            || !isLocalStorage
            || currentProject?.backend === 'remote'
            || currentProject?.backend === 'desktop'
        ) return;

        let source: EventSource | null = null;
        let disposed = false;

        // EventSource cannot set the Authorization header, and the JWT lives in
        // localStorage (not cookies), so pass it as a query parameter instead.
        (async () => {
            const token = await getToken();
            if (disposed) return;
            const watchUrl = `${SHEET_CHAT_SITE || ''}/api/file/watch?projectId=${encodeURIComponent(currentProject.id)}${token ? `&token=${encodeURIComponent(token)}` : ''}`;
            source = new EventSource(watchUrl);

            source.addEventListener('change', handleChange);
            source.onerror = (error) => {
                console.warn('Project file watcher disconnected:', error);
            };
        })();

        const scheduleRefresh = () => {
            if (refreshTimerRef.current) {
                window.clearTimeout(refreshTimerRef.current);
            }
            refreshTimerRef.current = window.setTimeout(() => {
                loadFiles(false);
                // Also ask the tree to reload so external changes are reflected
                setTreeRefreshSignal(s => s + 1);
                refreshTimerRef.current = null;
            }, 300);
        };

        const handleChange = async (e: MessageEvent) => {
            scheduleRefresh();
            // Notify preview to refresh when the current previewed file changes
            try {
                const data = JSON.parse(e.data);
                if (data.path) {
                    // The watcher also fires on file deletion (rename/unlink events).
                    // Skip deleted files so we don't trigger a /read request for a
                    // file that no longer exists.
                    const service = getProjectFileService();
                    if (!service || await service.exists(data.path)) {
                        window.dispatchEvent(new CustomEvent('file_watcher_change', {
                            detail: { path: data.path },
                        }));
                    }
                }
            } catch { /* ignore parse errors */ }
        };

        return () => {
            disposed = true;
            source?.removeEventListener('change', handleChange);
            source?.close();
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

            // Upload into the focused folder; otherwise upload to the project root.
            const uploadDir = focusDir && focusDir !== '/' ? focusDir : '/';
            const uploadBase = uploadDir === '/' ? '' : `${uploadDir}/`;

            for (const file of allowedFiles) {
                const blob = new Blob([file], { type: file.type });
                await service.writeBinary(`${uploadBase}${file.name}`, blob);
            }
            // Ask the tree to refresh itself so the new files show up
            setTreeRefreshSignal(s => s + 1);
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
                    // Ask the tree to reload so the deleted node disappears
                    setTreeRefreshSignal(s => s + 1);
                } catch (error) {
                    console.error('Failed to delete file:', error);
                }
            },
        });
    };

    const handleDeleteFolder = async (path: string, e: React.MouseEvent) => {
        e.stopPropagation();
        const service = getProjectFileService();
        if (!service) return;

        showAlert({
            title: t('common.delete_folder', 'Delete Folder'),
            description: t('common.confirm_delete_folder', 'Are you sure you want to delete this folder and all its contents?'),
            confirmText: t('common.delete', 'Delete'),
            cancelText: t('common.cancel', 'Cancel'),
            onConfirm: async () => {
                try {
                    // Unselect all descendant files before removal
                    const list = await service.readDir(path, { recursive: true });
                    const filePaths = list.filter(f => !f.isDirectory).map(f => f.path);
                    if (filePaths.length > 0) {
                        toggleSelectPaths(filePaths, false);
                    }
                    setSelectedFolderPaths(prev => prev.filter(p => p !== path && !p.startsWith(`${path}/`)));
                    await service.rmdir(path, true);
                    // Ask the tree to reload so the deleted folder disappears
                    setTreeRefreshSignal(s => s + 1);
                } catch (error) {
                    console.error('Failed to delete folder:', error);
                }
            },
        });
    };

    const handleOpenFile = async (path: string, e: React.MouseEvent) => {
        console.log('handleOpenFile')
        e.stopPropagation();
        if (!isLocalStorage) return;

        // try {
        //     await api.fileOpen({
        //         projectId: currentProject?.id,
        //         filePath: path,
        //     });
        // } catch (error) {
        //     console.error('Failed to open file:', error);
        //     showAlert({
        //         title: t('common.open_file_failed', 'Open File Failed'),
        //         description: t('common.open_file_failed_desc', 'Unable to open this file with the system default application.'),
        //         confirmText: t('common.got_it', 'Got it'),
        //     });
        // }
    };

    const handleDownloadFile = async (path: string, e: React.MouseEvent) => {
        e.stopPropagation();

        // Track downloading state so the tree node can show a spinner
        setDownloadingPath(path);
        // 原生壳内 <a download> 是无效的（WebView 无下载管理器）：原生保存失败时
        // 必须给出可见的错误提示，绝不能静默回退到链接点击（真机上表现为毫无反应）
        const showDownloadError = (detail?: string) => {
            showAlert({
                title: t('common.download_file_failed', 'Download File Failed'),
                description: detail
                    ? `${t('common.download_file_failed_desc', 'Unable to download this file.')}\n${detail}`
                    : t('common.download_file_failed_desc', 'Unable to download this file.'),
                confirmText: t('common.got_it', 'Got it'),
            });
        };
        try {
            // 电脑端项目：文件字节走云中转（docs 6.5），不读进内存也不经中继 WS
            if (currentProject?.backend === 'desktop' && currentProject?.deviceId) {
                // Capacitor 原生壳：先经中转取回字节再走系统分享面板
                if (isNativeShell()) {
                    const { blob, fileName } = await fetchDesktopFileBlob(
                        { deviceId: currentProject.deviceId, id: currentProject.id },
                        path,
                    );
                    const saved = await saveOrShareFile(blob, fileName);
                    if (!saved.ok) showDownloadError(saved.error);
                    return;
                }
                await downloadDesktopFileViaTransit(
                    { deviceId: currentProject.deviceId, id: currentProject.id },
                    path,
                );
                return;
            }

            const service = getProjectFileService();
            if (!service) return;

            // Read the file content as a Blob via the file service API
            const blob = await service.readBlob(path);
            const fileName = path.split('/').pop() || path;

            // Capacitor 原生壳：走 Filesystem 落盘 + 系统分享面板（保存到文件 / 用应用打开）；
            // Web 环境返回 ok=false，继续走标准下载链接。
            if (isNativeShell()) {
                const saved = await saveOrShareFile(blob, fileName);
                if (!saved.ok) showDownloadError(saved.error);
                return;
            }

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
            showDownloadError(error instanceof Error ? error.message : String(error));
        } finally {
            // Clear only if no newer download has started
            setDownloadingPath((current) => (current === path ? null : current));
        }
    };

    const buildDataContext = (paths: string[]): DataContextItem[] => {
        return paths.map(path => ({
            type: 'file',
            data: { path, name: path.split('/').pop() || path },
            hint: `The following project file is being referenced: ${path}. You can read it using file tools.`
        }));
    };

    // Folder context items: include the full parent-to-child path chain of the
    // folder, not just its name (supports empty folders with no selectable files)
    const buildFolderContext = (paths: string[]): DataContextItem[] => {
        return paths.map(path => {
            const cleanPath = path.replace(/^\/+|\/+$/g, '');
            const segments = cleanPath.split('/').filter(Boolean);
            // Hierarchy from project root down to the folder, e.g. ['docs', 'docs/api', 'docs/api/v2']
            const pathChain = segments.map((_, i) => segments.slice(0, i + 1).join('/'));
            return {
                type: 'file',
                data: {
                    path: cleanPath || '/',
                    fullPath: '/' + cleanPath,
                    parentPath: segments.length > 1 ? segments.slice(0, -1).join('/') : '/',
                    name: segments[segments.length - 1] || path,
                    pathChain,
                    isDirectory: true,
                },
                hint: `The following project folder is referenced by its full path from the project root: ${cleanPath || '/'}. Parent-to-child path chain: ${pathChain.join(' / ')}. You can list and read the files inside it using file tools.`
            };
        });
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

    // Batch toggle: used by folder checkboxes to select/deselect all descendant files
    const toggleSelectPaths = (paths: string[], selected: boolean) => {
        const updated = new Set(selectedFiles);
        for (const p of paths) {
            if (selected) {
                updated.add(p);
            } else {
                updated.delete(p);
            }
        }
        setSelectedFiles(updated);
    };

    // Add selected files and folders to chat context (explicit user action)
    // ─── Wiki selection ───────────────────────────────────────
    const toggleWikiPageSelection = (pagePath: string) => {
        setSelectedWikiPages(prev => {
            const updated = new Set(prev);
            if (updated.has(pagePath)) {
                updated.delete(pagePath);
            } else {
                updated.add(pagePath);
            }
            return updated;
        });
    };

    // Wiki pages live in the project's wiki/ directory, so they can be read
    // with the regular file tools.
    const buildWikiContext = (pagePaths: string[]): DataContextItem[] => {
        return pagePaths.map(pagePath => {
            const fullPath = `wiki/${pagePath}`;
            const name = pagePath.split('/').pop() || pagePath;
            return {
                type: 'wiki_page',
                data: { path: fullPath, name },
                hint: `The following project wiki page is being referenced: ${fullPath}. You can read it using file tools.`
            };
        });
    };

    const handleAddWikiToChat = () => {
        if (selectedWikiPages.size === 0) return;
        const items = buildWikiContext(Array.from(selectedWikiPages));
        mergeDataContextItems?.(items);
        setSelectedWikiPages(new Set());
        if (closeOnAdd) onClose?.();
    };

    const handleAddToChat = () => {
        if (selectedFiles.size === 0 && selectedFolderPaths.length === 0) return;
        const items = [
            ...buildDataContext(Array.from(selectedFiles)),
            ...buildFolderContext(selectedFolderPaths),
        ];
        if (items.length > 0) {
            mergeDataContextItems?.(items);
        } else {
            removeDataContextItemByType?.('file');
        }
        setSelectedFiles(new Set());
        setSelectedFolderPaths([]);
        if (closeOnAdd) onClose?.();
    };

    // Pick mode: report selected file paths to the caller (folders are dropped)
    const handlePickFiles = () => {
        if (!onPickFiles || selectedFiles.size === 0) return;
        onPickFiles(Array.from(selectedFiles));
        setSelectedFiles(new Set());
        setSelectedFolderPaths([]);
        if (closeOnAdd) onClose?.();
    };

    const handleBatchDelete = () => {
        const service = getProjectFileService();
        if (!service || selectedFiles.size === 0) return;

        const count = selectedFiles.size;
        showAlert({
            title: t('common.delete_files', 'Delete Files'),
            description: t('common.confirm_delete_multiple', 'Are you sure you want to delete {{count}} selected files?', { count }),
            confirmText: t('common.delete', 'Delete'),
            cancelText: t('common.cancel', 'Cancel'),
            onConfirm: async () => {
                try {
                    const paths = Array.from(selectedFiles);
                    await Promise.all(paths.map(p => service.deleteFile(p)));
                    setSelectedFiles(new Set());
                    removeDataContextItemByType?.('file');
                    await loadFiles();
                    // Ask the tree to reload so the deleted nodes disappear
                    setTreeRefreshSignal(s => s + 1);
                } catch (error) {
                    console.error('Failed to batch delete files:', error);
                }
            },
        });
    };

    const [editDialogOpen, setEditDialogOpen] = useState(false);

    const openEditDialog = useCallback(() => {
        if (!currentProject) return;
        setEditDialogOpen(true);
    }, [currentProject]);

    const handleDocumentShare = useCallback(
        (path: string, fileName: string, e: React.MouseEvent) => {
            e.stopPropagation();
            if (
                !isProjectOwner ||
                currentProject == null ||
                typeof currentProject.id !== 'number'
            ) {
                return;
            }
            setShareTarget({ path, name: fileName });
            setShareDialogOpen(true);
        },
        [isProjectOwner, currentProject?.id],
    );

    const showUpload = !hideUpload;
    const pickMode = Boolean(onPickFiles);
    const effectiveFilter: FileCategory = pickMode && imageOnly ? 'image' : fileFilter;

    return (
        <div className={cn("flex flex-col flex-1 overflow-auto dark:bg-card", className)}>
            {/* Header */}
            {!hideHeader && (
                <div className="flex items-center justify-between px-2 py-2 border-b dark:border-border shrink-0" style={{ WebkitAppRegion: 'drag' as any }}>
                    <div className="flex items-center gap-2" style={{ WebkitAppRegion: 'no-drag' as any }}>
                        <span className="text-sm font-semibold text-gray-800 dark:text-foreground">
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
                    {/* Tab bar */}
                    <div className="flex items-center  border-b dark:border-border shrink-0 h-8" style={{ WebkitAppRegion: 'drag' as any }}>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setActiveTab('files')}
                            style={{ WebkitAppRegion: 'no-drag' as any }}
                            className={cn(
                                'flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-none h-8 border-b-2 -mb-[1px]',
                                activeTab === 'files'
                                    ? 'border-primary text-primary'
                                    : 'border-transparent text-gray-500 dark:text-muted-foreground hover:text-gray-700 dark:hover:text-foreground'
                            )}
                        >
                            <FolderOpen className="h-3.5 w-3.5" />
                            {t('common.files', 'Files')}
                        </Button>
                        {!pickMode && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setActiveTab('wiki')}
                                style={{ WebkitAppRegion: 'no-drag' as any }}
                                className={cn(
                                    'flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-none h-8 border-b-2 -mb-[1px]',
                                    activeTab === 'wiki'
                                        ? 'border-primary text-primary'
                                        : 'border-transparent text-gray-500 dark:text-muted-foreground hover:text-gray-700 dark:hover:text-foreground'
                                )}
                            >
                                <BookOpen className="h-3.5 w-3.5" />
                                {t('common.wiki', 'Wiki')}
                            </Button>
                        )}
                        <div className="ml-auto flex items-center gap-0.5 mr-2" style={{ WebkitAppRegion: 'no-drag' as any }}>
                            {/* {currentProject?.path && (
                                <button
                                    onClick={() => {
                                        const folderPath = activeTab === 'wiki'
                                            ? currentProject.path + '/wiki'
                                            : currentProject.path;
                                        api.fileOpen({
                                            projectId: currentProject?.id,
                                            filePath: folderPath,
                                        });
                                    }}
                                    className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400 hover:text-gray-600 dark:hover:text-foreground shrink-0"
                                    title={activeTab === 'wiki' ? t('common.open_wiki_folder', 'Open Wiki Folder') : t('common.open_project_folder', 'Open Project Folder')}
                                >
                                    <ExternalLink className="h-4 w-4" />
                                </button>
                            )}*/}
                            {!pickMode && (
                                <button
                                    onClick={openEditDialog}
                                    className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400 hover:text-gray-600 dark:hover:text-foreground shrink-0"
                                    title={t('common.project_settings', 'Project Settings')}
                                >
                                    <Settings className="h-4 w-4" />
                                </button>
                            )}
                            {onClose && (
                                <button
                                    onClick={onClose}
                                    className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400 hover:text-gray-600 dark:hover:text-foreground shrink-0"
                                    title={t('common.close', 'Close')}
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-col flex-1 overflow-auto">
                        {/* Shared: upload + search + filter (files tab only) */}
                        {activeTab === 'files' && (
                            <FileListHeader
                                files={files}
                                fileFilter={effectiveFilter}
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
                                showCategories={!pickMode || !imageOnly}
                            />
                        )}

                        {/* Content: image wall in image-only pick mode, tree view otherwise */}
                        {pickMode && imageOnly ? (
                            <div className="flex-1 min-h-0 overflow-y-auto dark:bg-card">
                                {loading ? (
                                    <div className="flex justify-center items-center py-12">
                                        <Loader2 className="animate-spin h-6 w-6 text-primary" />
                                    </div>
                                ) : (
                                    <ImageGrid
                                        items={files.filter((f) => isImageFile(f.name)
                                            && (!searchQuery.trim() || f.name.toLowerCase().includes(searchQuery.trim().toLowerCase())))}
                                        selectedFiles={selectedFiles}
                                        onToggle={toggleFileSelection}
                                    />
                                )}
                            </div>
                        ) : activeTab === 'files' ? (
                            <div className="flex-1 min-h-0 dark:bg-card">
                            <FileTree
                                isLocalStorage={isLocalStorage}
                                selectedFiles={selectedFiles}
                                fileFilter={effectiveFilter}
                                searchQuery={searchQuery}
                                onToggleSelect={toggleFileSelection}
                                onToggleSelectPaths={toggleSelectPaths}
                                onFolderSelectionChange={setSelectedFolderPaths}
                                onFocusDirChange={setFocusDir}
                                refreshSignal={treeRefreshSignal}
                                onDeleteFile={handleDeleteFile}
                                onDeleteFolder={handleDeleteFolder}
                                onOpenFile={handleOpenFile}
                                onDownloadFile={handleDownloadFile}
                                onPreviewFile={onPreviewFile}
                                previewLoadingPath={previewLoadingPath}
                                downloadingPath={downloadingPath}
                                viewMode="tree"
                                sortKey={sortKey}
                                sortOrder={sortOrder}
                                onSortChange={handleSortChange}
                                onOpenProjectSettings={openEditDialog}
                                onDocumentShare={isProjectOwner ? handleDocumentShare : undefined}
                            />
                        </div>
                        ) : (
                            <WikiTab
                                onPreviewFile={onPreviewFile}
                                selectedPages={selectedWikiPages}
                                onToggleSelectPage={toggleWikiPageSelection}
                            />
                        )}


                    </div>

                    {/* Footer: Add to chat */}
                    {activeTab === 'files' && (selectedFiles.size > 0 || selectedFolderPaths.length > 0) && (
                        <div className="flex-shrink-0 py-2 px-3 border-t dark:border-border space-y-1.5 dark:bg-card">
                            <div className="text-xs text-gray-500 dark:text-muted-foreground font-medium">
                                {selectedFolderPaths.length > 0
                                    ? t('common.selected_count_with_folders', 'Selected {{count}} files, {{folderCount}} folders', { count: selectedFiles.size, folderCount: selectedFolderPaths.length })
                                    : t('common.selected_count', 'Selected {{count}} files', { count: selectedFiles.size })}
                            </div>
                            <div className="flex gap-2">
                                <Button
                                    variant="default"
                                    size="sm"
                                    className="flex-1 h-8"
                                    onClick={pickMode ? handlePickFiles : handleAddToChat}
                                    disabled={pickMode && selectedFiles.size === 0}
                                >
                                    {pickMode
                                        ? (confirmLabel || t('common.add_to_chat', 'Add to chat'))
                                        : t('common.add_to_chat', 'Add to chat')}
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="flex-1 h-8"
                                    onClick={() => { setSelectedFiles(new Set()); setSelectedFolderPaths([]); }}
                                >
                                    {t('common.cancel', 'Cancel')}
                                </Button>
                                {!closeOnAdd && !pickMode && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="shrink-0 h-8 w-8 p-0 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
                                        onClick={() => handleBatchDelete()}
                                        title={t('common.delete_selected', 'Delete') + ` (${selectedFiles.size})`}
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                )}
                            </div>
                        </div>
                    )}

                    {activeTab === 'wiki' && selectedWikiPages.size > 0 && (
                        <div className="flex-shrink-0 py-2 px-3 border-t dark:border-border space-y-1.5 dark:bg-card">
                            <div className="text-xs text-gray-500 dark:text-muted-foreground font-medium">
                                {t('common.selected_count_pages', 'Selected {{count}} pages', { count: selectedWikiPages.size })}
                            </div>
                            <div className="flex gap-2">
                                <Button
                                    variant="default"
                                    size="sm"
                                    className="flex-1 h-8"
                                    onClick={handleAddWikiToChat}
                                >
                                    {t('common.add_to_chat', 'Add to chat')}
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="flex-1 h-8"
                                    onClick={() => setSelectedWikiPages(new Set())}
                                >
                                    {t('common.cancel', 'Cancel')}
                                </Button>
                            </div>
                        </div>
                    )}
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

            <EnterpriseProjectSettingsDialog
                open={editDialogOpen}
                onOpenChange={setEditDialogOpen}
                project={currentProject}
                setCurrentProject={setCurrentProject}
                setProjects={setProjects}
                reloadProjects={loadProjects}
            />
            {/* 注意不能用 `currentProject?.id &&`：默认项目 id=0 是 falsy，会把字面量 0 渲染出来且弹窗不挂载 */}
            {shareTarget && currentProject?.id != null && (
                <DocumentShareSettingsEnter
                    open={shareDialogOpen}
                    onOpenChange={(open) => {
                        setShareDialogOpen(open);
                        if (!open) setShareTarget(null);
                    }}
                    projectId={currentProject.id}
                    filePath={shareTarget.path}
                    fileName={shareTarget.name}
                    isOwner={isProjectOwner}
                />
            )}
        </div>
    );
}
