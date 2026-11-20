import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { FolderOpen, BookOpen, X, Loader2, Trash2, FileText, Settings, ExternalLink, Library, Upload } from "lucide-react";
import { Button } from 'chat-list/components/ui/button';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import { getProjectFileService, FileEntry } from 'chat-list/service/file';
import { zoteroItem, zoteroDownload, ZoteroItem, ZoteroAttachment } from 'chat-list/service/zotero';
// 云端项目运行时切换到企业版侧栏（双版本并存，此处必须显式指定后缀）
import FileListViewerEnter from './index.enter';
import useChatState from 'chat-list/hook/useChatState';
import { DataContextItem } from 'chat-list/types/plugin';
import { useAlert } from 'chat-list/components/ui/use-alert';
import { getScopedApiOrigin } from 'chat-list/config/site-scoped';
import { getActiveBackendScope } from 'chat-list/service/backend-scope';
import api from '@api/index';
import userApi from '@api/user';
import { FileListHeader } from './file-list';
import FileTree from './file-tree';
import ImageGrid from './image-grid';
import { isImageFile } from './image-preview';
import WikiTab from './wiki-tab';
import ZoteroTab from './zotero-tab';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "chat-list/components/ui/dialog";
import { Input } from "chat-list/components/ui/input";
import { Label } from "chat-list/components/ui/label";
import SyncToCloudDialog from './sync-to-cloud-dialog.desk';
import { isRemoteAuthenticated } from 'chat-list/local/remote';

type FileCategory = 'all' | 'image' | 'code' | 'excel' | 'word' | 'pdf';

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
    const pdfExts = ['pdf'];

    if (imageExts.includes(ext)) return 'image';
    if (codeExts.includes(ext) || dataExts.includes(ext)) return 'code';
    if (excelExts.includes(ext)) return 'excel';
    if (wordExts.includes(ext)) return 'word';
    if (pdfExts.includes(ext)) return 'pdf';
    return 'word';
}

// ─── Polling interval (ms) ────────────────────────────────
const POLL_INTERVAL = 500;

export default function FileListViewer(props: IFileListViewerProps) {
    const { className, hideUpload, hideHeader, title, onPreviewFile, onClose, previewLoadingPath, closeOnAdd, onPickFiles, imageOnly, confirmLabel } = props;
    const { t } = useTranslation(['base', 'wiki']);
    const { currentProject, mergeDataContextItems, removeDataContextItemByType, setProjects, setCurrentProject } = useChatState() as any;
    const { showAlert } = useAlert();
    const [activeTab, setActiveTab] = useState<'files' | 'wiki' | 'zotero'>('files');
    const [files, setFiles] = useState<FileEntry[]>([]);
    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
    // Folder paths checked via folder checkboxes (reported by FileTree)
    const [selectedFolderPaths, setSelectedFolderPaths] = useState<string[]>([]);
    // Wiki pages checked in the Wiki tab (paths relative to the wiki/ directory)
    const [selectedWikiPages, setSelectedWikiPages] = useState<Set<string>>(new Set());
    // Zotero items checked in the Zotero tab (key -> item metadata)
    const [selectedZoteroItems, setSelectedZoteroItems] = useState<Map<string, ZoteroItem>>(new Map());
    // Progress message while downloading Zotero attachments for "Add to chat"
    const [addingZotero, setAddingZotero] = useState(false);
    const [zoteroProgress, setZoteroProgress] = useState('');
    // Resolved focus directory reported by FileTree (upload target)
    const [focusDir, setFocusDir] = useState<string>('/');
    // Incremented to ask FileTree to refresh itself (e.g. after upload)
    const [treeRefreshSignal, setTreeRefreshSignal] = useState(0);
    const [dragOver, setDragOver] = useState(false);
    // Path of the file currently being downloaded (drives the spinner on its tree node)
    const [downloadingPath, setDownloadingPath] = useState<string | null>(null);
    const [fileFilter, setFileFilter] = useState<FileCategory>('all');
    const [searchQuery, setSearchQuery] = useState('');
    // Sort settings for the tree view (key: name / time, direction asc / desc),
    // persisted to localStorage so the choice survives page reloads.
    const SORT_STORAGE_KEY = 'sally-project-files-sort';
    const [sortKey, setSortKey] = useState<'name' | 'time'>(() => {
        if (typeof window !== 'undefined') {
            try {
                const saved = JSON.parse(localStorage.getItem(SORT_STORAGE_KEY) || '');
                if (saved?.key === 'name' || saved?.key === 'time') return saved.key;
            } catch { /* ignore invalid stored value */ }
        }
        return 'name';
    });
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>(() => {
        if (typeof window !== 'undefined') {
            try {
                const saved = JSON.parse(localStorage.getItem(SORT_STORAGE_KEY) || '');
                if (saved?.order === 'asc' || saved?.order === 'desc') return saved.order;
            } catch { /* ignore invalid stored value */ }
        }
        return 'asc';
    });
    const handleSortChange = useCallback((key: 'name' | 'time', order: 'asc' | 'desc') => {
        setSortKey(key);
        setSortOrder(order);
        try {
            localStorage.setItem(SORT_STORAGE_KEY, JSON.stringify({ key, order }));
        } catch { /* ignore storage errors */ }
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

    // 云端项目：Zotero 依赖本地 Zotero 服务，隐藏页签
    const isRemoteProject = currentProject?.backend === 'remote';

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

    // Load files when currentProject changes
    useEffect(() => {
        if (currentProject) {
            loadProjectFiles();
        } else {
            setFiles([]);
        }
        setSelectedFiles(new Set());
        setSelectedWikiPages(new Set());
        setSelectedZoteroItems(new Map());
        setActiveTab('files');
        setFileFilter('all');
        setSearchQuery('');
    }, [currentProject, loadProjectFiles]);

    useEffect(() => {
        if (typeof currentProject?.id == 'undefined' || !isLocalStorage) return;

        let source: EventSource | null = null;
        let disposed = false;

        // EventSource cannot set the Authorization header, and the JWT lives in
        // localStorage (not cookies), so pass it as a query parameter instead.
        (async () => {
            const scope = getActiveBackendScope();
            const token = await scope.getToken();
            if (disposed) return;
            const origin = getScopedApiOrigin();
            const watchUrl = `${origin}/api/file/watch?projectId=${encodeURIComponent(currentProject.id)}${token ? `&token=${encodeURIComponent(token)}` : ''}`;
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
        const service = getProjectFileService();
        if (!service) return;

        // Track downloading state so the tree node can show a spinner
        setDownloadingPath(path);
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

    // ─── Zotero selection ─────────────────────────────────────
    const toggleZoteroItemSelection = (item: ZoteroItem) => {
        setSelectedZoteroItems(prev => {
            const updated = new Map(prev);
            if (updated.has(item.key)) {
                updated.delete(item.key);
            } else {
                updated.set(item.key, item);
            }
            return updated;
        });
    };

    /** 取条目的最佳可下载附件（与 zotero-tab 的预览逻辑一致：优先 PDF） */
    const pickBestZoteroAttachment = (attachments: ZoteroAttachment[]): ZoteroAttachment | null => {
        if (!attachments || attachments.length === 0) return null;
        return (
            attachments.find((a) => a.linkMode === 'imported_file' && (a.contentType || '').includes('pdf')) ||
            attachments.find((a) => (a.contentType || '').includes('pdf')) ||
            attachments.find((a) => a.linkMode === 'imported_file') ||
            attachments[0]
        );
    };

    // Build context items for the selected Zotero references. When a suitable
    // attachment can be downloaded into the project, reference it as a project
    // file; otherwise fall back to the item metadata and point the model to the
    // built-in Zotero MCP tools. Returns per-item stats so the caller can tell
    // the user which items were added only as metadata.
    const buildZoteroContext = async (items: ZoteroItem[]): Promise<{
        items: DataContextItem[];
        downloaded: number;
        noAttachment: number;
        failed: number;
    }> => {
        const result: DataContextItem[] = [];
        let downloaded = 0;
        let noAttachment = 0;
        let failed = 0;
        const projectId = currentProject?.id ?? 0;
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            setZoteroProgress(t('common.downloading_reference_progress', 'Downloading reference {{count}}/{{total}}...', { count: i + 1, total: items.length }));
            let downloadedPath: string | null = null;
            try {
                const res = await zoteroItem(projectId, item.key);
                const att = pickBestZoteroAttachment(res.attachments || []);
                if (att) {
                    const dl = await zoteroDownload(projectId, item.key, att);
                    downloadedPath = dl?.relativePath || null;
                    if (!downloadedPath) {
                        failed += 1;
                    }
                } else {
                    noAttachment += 1;
                }
            } catch (error) {
                console.warn('Failed to download Zotero attachment, falling back to item metadata:', error);
                failed += 1;
            }

            if (downloadedPath) {
                downloaded += 1;
                result.push({
                    type: 'zotero_file',
                    data: { path: downloadedPath, name: item.title, zoteroKey: item.key },
                    hint: `The following reference attachment is a project file: ${downloadedPath} (Zotero item: ${item.creators.slice(0, 3).join(', ')}${item.date ? `, ${item.date.slice(0, 4)}` : ''}). You can read it using file tools.`
                });
            } else {
                result.push({
                    type: 'zotero_item',
                    data: {
                        key: item.key,
                        title: item.title,
                        itemType: item.itemType,
                        creators: item.creators,
                        date: item.date,
                        doi: item.doi,
                        publicationTitle: item.publicationTitle,
                        abstract: item.abstract,
                        tags: item.tags,
                    },
                    hint: `This is a Zotero reference item (key: ${item.key}) without a locally downloaded attachment. Use the built-in Zotero MCP tools to retrieve details: 'zotero_item_metadata' or 'zotero_item_fulltext' with item_key="${item.key}", and 'zotero_search_items' to search the library.`
                });
            }
        }
        return { items: result, downloaded, noAttachment, failed };
    };

    const handleAddWikiToChat = () => {
        if (selectedWikiPages.size === 0) return;
        const items = buildWikiContext(Array.from(selectedWikiPages));
        mergeDataContextItems?.(items);
        setSelectedWikiPages(new Set());
        if (closeOnAdd) onClose?.();
    };

    const handleAddZoteroToChat = async () => {
        if (selectedZoteroItems.size === 0 || addingZotero) return;
        setAddingZotero(true);
        try {
            const { items, downloaded, noAttachment, failed } = await buildZoteroContext(Array.from(selectedZoteroItems.values()));
            if (items.length > 0) {
                mergeDataContextItems?.(items);
            }
            setSelectedZoteroItems(new Map());
            if (closeOnAdd && items.length > 0) onClose?.();

            // Tell the user when some references could not be added as local
            // files (download failed or no attachment): they were still added
            // as item metadata for the Zotero MCP tools to look up.
            const fallbackCount = noAttachment + failed;
            if (fallbackCount > 0) {
                showAlert({
                    title: t('common.zotero_partial_added', 'References Added'),
                    description: failed > 0
                        ? t('common.zotero_download_failed_desc', '{{downloaded}} attachment(s) downloaded. {{fallback}} item(s) could not be downloaded and were added as metadata only — the assistant can still look them up with the Zotero tools.', { downloaded, fallback: fallbackCount })
                        : t('common.zotero_no_attachment_desc', '{{downloaded}} attachment(s) downloaded. {{noAttachment}} item(s) have no downloadable attachment and were added as metadata — the assistant can look them up with the Zotero tools.', { downloaded, noAttachment }),
                    confirmText: t('common.got_it', 'Got it'),
                });
            }
        } catch (error) {
            console.error('Failed to add Zotero items to chat:', error);
            showAlert({
                title: t('common.add_to_chat_failed', 'Add to Chat Failed'),
                description: t('common.add_to_chat_failed_desc', 'Failed to prepare the selected references. Please try again.'),
                confirmText: t('common.got_it', 'Got it'),
            });
        } finally {
            setAddingZotero(false);
            setZoteroProgress('');
        }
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

    // ─── Edit Project (settings) ────────────────────────────────
    const [editDialogOpen, setEditDialogOpen] = useState(false);
    const [editProjectName, setEditProjectName] = useState('');
    const [editProjectPath, setEditProjectPath] = useState('');
    const [editingProject, setEditingProject] = useState(false);
    const editFolderInputRef = useRef<HTMLInputElement>(null);

    // ─── Sync to Cloud ──────────────────────────────────────────
    const [syncDialogOpen, setSyncDialogOpen] = useState(false);

    const openEditDialog = useCallback(() => {
        if (!currentProject) return;
        setEditProjectName(currentProject.name || '');
        setEditProjectPath(currentProject.path || '');
        setEditDialogOpen(true);
    }, [currentProject]);

    const handleEditFolderSelect = async () => {
        const electronAPI = (window as any).electronAPI;
        if (electronAPI?.selectFolder) {
            const folderPath = await electronAPI.selectFolder();
            if (folderPath) {
                setEditProjectPath(folderPath);
            }
        } else {
            if (editFolderInputRef.current) {
                editFolderInputRef.current.click();
            }
        }
    };

    const handleEditWebkitFolderSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (files && files.length > 0) {
            const firstFile = files[0] as File & { webkitRelativePath?: string };
            if (firstFile.webkitRelativePath) {
                const folderName = firstFile.webkitRelativePath.split('/')[0];
                setEditProjectPath(folderName);
            }
            if (editFolderInputRef.current) {
                editFolderInputRef.current.value = '';
            }
        }
    };

    const onUpdateProject = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!currentProject || !editProjectName.trim()) return;

        setEditingProject(true);
        try {
            // For both default (id=0) and regular projects, call the API.
            // The backend handles id=0 by writing to ~/.Sally/config/default-project.json.
            const updated = await userApi.updateProject({
                id: currentProject.id,
                name: editProjectName.trim(),
                path: editProjectPath || currentProject.path || '',
            });

            // Reload projects list and update current project
            try {
                const list = await userApi.getProjects();
                // Normalize like project-list does: filter id===0, prepend default
                const filtered = (list || []).filter((p: any) => p.id !== 0);
                const defaultProj = {
                    id: 0,
                    name: editProjectName.trim(),
                    email: '',
                    storage: 'local',
                    path: editProjectPath || currentProject.path || ''
                };
                const normalizedList = [defaultProj, ...filtered];
                if (setProjects) setProjects(normalizedList);
            } catch {
                // ignore reload failure
            }

            // Update current project with new data
            const newCurrent = updated || { ...currentProject, name: editProjectName.trim(), path: editProjectPath || currentProject.path };
            if (setCurrentProject) setCurrentProject(newCurrent);

            setEditDialogOpen(false);
        } catch (error) {
            console.error('Failed to update project:', error);
            showAlert({
                title: t('common.update_project_failed', 'Update Failed'),
                description: t('common.update_project_failed_desc', 'Failed to update project settings. Please try again.'),
                confirmText: t('common.got_it', 'Got it'),
            });
        } finally {
            setEditingProject(false);
        }
    };

    const showUpload = !hideUpload;

    // 云端项目：使用企业版侧栏（含项目设置/成员授权/文档分享，且自带 Wiki 页签）。
    // Zotero 依赖本地 Zotero 服务，企业版侧栏本身不包含该页签。
    const pickMode = Boolean(onPickFiles);
    const effectiveFilter: FileCategory = pickMode && imageOnly ? 'image' : fileFilter;

    if (isRemoteProject) {
        return (
            <FileListViewerEnter
                className={className}
                hideUpload={hideUpload}
                hideHeader={hideHeader}
                title={title}
                onPreviewFile={onPreviewFile}
                onClose={onClose}
                previewLoadingPath={previewLoadingPath}
                closeOnAdd={closeOnAdd}
                onPickFiles={onPickFiles}
                imageOnly={imageOnly}
                confirmLabel={confirmLabel}
            />
        );
    }

    return (
        <div className={cn("flex flex-col flex-1 overflow-auto dark:bg-black", className)}>
            {/* Header */}
            {!hideHeader && (
                <div className="flex items-center justify-between px-2 py-2 border-b dark:border-slate-800 shrink-0" style={{ WebkitAppRegion: 'drag' as any }}>
                    <div className="flex items-center gap-2" style={{ WebkitAppRegion: 'no-drag' as any }}>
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
                    {/* Tab bar */}
                    <div className="flex items-center  border-b dark:border-slate-800 shrink-0 h-8" style={{ WebkitAppRegion: 'drag' as any }}>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setActiveTab('files')}
                            style={{ WebkitAppRegion: 'no-drag' as any }}
                            className={cn(
                                'flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-none h-8 border-b-2 -mb-[1px]',
                                activeTab === 'files'
                                    ? 'border-primary text-primary'
                                    : 'border-transparent text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-300'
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
                                        : 'border-transparent text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-300'
                                )}
                            >
                                <BookOpen className="h-3.5 w-3.5" />
                                {t('common.wiki', 'Wiki')}
                            </Button>
                        )}
                        {!isRemoteProject && !pickMode && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setActiveTab('zotero')}
                                style={{ WebkitAppRegion: 'no-drag' as any }}
                                className={cn(
                                    'flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-none h-8 border-b-2 -mb-[1px]',
                                    activeTab === 'zotero'
                                        ? 'border-primary text-primary'
                                        : 'border-transparent text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-300'
                                )}
                            >
                                <Library className="h-3.5 w-3.5" />
                                {t('common.zotero', 'Zotero')}
                            </Button>
                        )}
                        <div className="ml-auto flex items-center gap-0.5 mr-2" style={{ WebkitAppRegion: 'no-drag' as any }}>
                            {currentProject?.path && (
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
                                    className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-gray-600 dark:hover:text-slate-300 shrink-0"
                                    title={activeTab === 'wiki' ? t('common.open_wiki_folder', 'Open Wiki Folder') : t('common.open_project_folder', 'Open Project Folder')}
                                >
                                    <ExternalLink className="h-4 w-4" />
                                </button>
                            )}
                            {!pickMode && (
                                <button
                                    onClick={openEditDialog}
                                    className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-gray-600 dark:hover:text-slate-300 shrink-0"
                                    title={t('common.project_settings', 'Project Settings')}
                                >
                                    <Settings className="h-4 w-4" />
                                </button>
                            )}
                            {onClose && (
                                <button
                                    onClick={onClose}
                                    className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-gray-600 dark:hover:text-slate-300 shrink-0"
                                    title={t('common.close', 'Close')}
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            )}
                        </div>
                    </div>

                    {activeTab === 'files' ? (
                    <div className="flex flex-col flex-1 overflow-auto">
                        {/* Shared: upload + search + filter */}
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

                        {/* Content: image wall in image-only pick mode, tree view otherwise */}
                        {pickMode && imageOnly ? (
                            <div className="flex-1 min-h-0 overflow-y-auto dark:bg-black">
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
                        ) : (
                            <div className="flex-1 min-h-0 dark:bg-black">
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
                            />
                        </div>
                        )}


                    </div>
                    ) : activeTab === 'wiki' ? (
                        <WikiTab
                            onPreviewFile={onPreviewFile}
                            selectedPages={selectedWikiPages}
                            onToggleSelectPage={toggleWikiPageSelection}
                        />
                    ) : !isRemoteProject && activeTab === 'zotero' ? (
                        <ZoteroTab
                            onPreviewFile={onPreviewFile}
                            selectedItems={new Set(selectedZoteroItems.keys())}
                            onToggleSelectItem={toggleZoteroItemSelection}
                        />
                    ) : null}

                    {/* Footer: Add to chat (files tab only) */}
                    {activeTab === 'files' && (selectedFiles.size > 0 || selectedFolderPaths.length > 0) && (
                        <div className="flex-shrink-0 py-2 px-3 border-t dark:border-slate-800 space-y-1.5 dark:bg-black">
                            <div className="text-xs text-gray-500 dark:text-slate-400 font-medium">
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
                                {/* Sync to Cloud button — only for local projects */}
                                {currentProject?.backend !== 'remote' && !pickMode && (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="shrink-0 h-8 w-8 p-0"
                                        onClick={() => setSyncDialogOpen(true)}
                                        disabled={!isRemoteAuthenticated()}
                                        title={isRemoteAuthenticated()
                                            ? t('desk.sync_to_cloud', 'Sync to Cloud')
                                            : t('desk.sync_login_required', 'Please login to enterprise server first.')}
                                    >
                                        <Upload className="h-4 w-4" />
                                    </Button>
                                )}
                                {!closeOnAdd && (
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
                        <div className="flex-shrink-0 py-2 px-3 border-t dark:border-slate-800 space-y-1.5 dark:bg-black">
                            <div className="text-xs text-gray-500 dark:text-slate-400 font-medium">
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

                    {activeTab === 'zotero' && selectedZoteroItems.size > 0 && (
                        <div className="flex-shrink-0 py-2 px-3 border-t dark:border-slate-800 space-y-1.5 dark:bg-black">
                            <div className="text-xs text-gray-500 dark:text-slate-400 font-medium">
                                {addingZotero
                                    ? zoteroProgress
                                    : t('common.selected_count_references', 'Selected {{count}} references', { count: selectedZoteroItems.size })}
                            </div>
                            <div className="flex gap-2">
                                <Button
                                    variant="default"
                                    size="sm"
                                    className="flex-1 h-8"
                                    onClick={handleAddZoteroToChat}
                                    disabled={addingZotero}
                                >
                                    {addingZotero && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                                    {t('common.add_to_chat', 'Add to chat')}
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="flex-1 h-8"
                                    onClick={() => setSelectedZoteroItems(new Map())}
                                    disabled={addingZotero}
                                >
                                    {t('common.cancel', 'Cancel')}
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

            {/* Edit Project Dialog */}
            <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>{t('common.project_settings', 'Project Settings')}</DialogTitle>
                        <DialogDescription>
                            {t('common.edit_project_desc', 'Update the project name and folder path.')}
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={onUpdateProject} className="space-y-4 py-2">
                        <div className="space-y-1">
                            <Label htmlFor="edit-name" className="text-left block text-sm font-medium text-gray-700">
                                {t('common.project_name', 'Project Name')} <span className="text-red-500">*</span>
                            </Label>
                            <Input
                                id="edit-name"
                                value={editProjectName}
                                onChange={(e) => setEditProjectName(e.target.value)}
                                placeholder={t('common.project_name_placeholder', "My Great Project")}
                                required
                                className="w-full mt-1"
                            />
                        </div>

                        {/* <div className="space-y-1">
                            <Label htmlFor="edit-localPath" className="text-left block text-sm font-medium text-gray-700">
                                {t('common.storage_path', 'Folder Path')}
                            </Label>
                            <div className="flex gap-2 mt-1">
                                <Input
                                    id="edit-localPath"
                                    value={editProjectPath}
                                    onChange={(e) => setEditProjectPath(e.target.value)}
                                    placeholder={t('common.storage_path_placeholder', 'Select or type folder path...')}
                                    className="flex-1"
                                />
                                <input
                                    ref={editFolderInputRef}
                                    type="file"
                                    {...({ webkitdirectory: '', directory: '' } as any)}
                                    className="hidden"
                                    onChange={handleEditWebkitFolderSelected}
                                />
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={handleEditFolderSelect}
                                    className="flex-shrink-0"
                                    title={t('common.browse_folder', 'Browse Folder')}
                                >
                                    <FolderOpen className="h-4 w-4 mr-1" />
                                    {t('common.browse', 'Browse')}
                                </Button>
                            </div>
                            {editProjectPath && (
                                <p className="text-[11px] text-gray-400 flex items-center gap-1 mt-1">
                                    <FileText className="h-3 w-3" />
                                    {t('common.folder_selected_hint', 'Files in this folder will be accessible as project files.')}
                                </p>
                            )}
                        </div> */}

                        <DialogFooter className="pt-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setEditDialogOpen(false)}
                            >
                                {t('common.cancel', 'Cancel')}
                            </Button>
                            <Button type="submit" disabled={editingProject}>
                                {editingProject && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {t('common.save', 'Save')}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Sync to Cloud Dialog */}
            <SyncToCloudDialog
                open={syncDialogOpen}
                onOpenChange={setSyncDialogOpen}
                selectedFiles={Array.from(selectedFiles)}
                selectedFolders={selectedFolderPaths}
            />
        </div>
    );
}
