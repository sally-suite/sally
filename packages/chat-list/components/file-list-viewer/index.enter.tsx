import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { FolderOpen, BookOpen, X, Loader2, Trash2, Settings, FileText, ExternalLink } from "lucide-react";
import { Button } from 'chat-list/components/ui/button';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import { getProjectFileService, FileEntry } from 'chat-list/service/file';
import useChatState from 'chat-list/hook/useChatState';
import { DataContextItem } from 'chat-list/types/plugin';
import { useAlert } from 'chat-list/components/ui/use-alert';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import { getProjectWikiEnable, setProjectWikiEnable } from 'chat-list/local/local';
import api from '@api/index';
import userApi from '@api/user';
import { wikiProcessedFiles, wikiIngest, wikiIngestAll, wikiInit, wikiRemove, wikiCancel, wikiJobStatus, JobState } from 'chat-list/service/wiki';
import FileList, { FileListHeader } from './file-list';
import FileTree from './file-tree';
import WikiTab from './wiki-tab';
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

type FileCategory = 'all' | 'image' | 'code' | 'excel' | 'word' | 'pdf';
type ViewMode = 'list' | 'tree';

interface IFileListViewerProps {
    className?: string;
    hideUpload?: boolean;
    hideHeader?: boolean;
    title?: string;
    onPreviewFile?: (path: string) => void;
    onClose?: () => void;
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
    const { className, hideUpload, hideHeader, title, onPreviewFile, onClose } = props;
    const { t } = useTranslation(['base', 'wiki']);
    const { currentProject, mergeDataContextItems, removeDataContextItemByType, provider, model, setProjects, setCurrentProject } = useChatState() as any;
    const { showAlert } = useAlert();
    const [viewMode, setViewMode] = useState<ViewMode>('list');
    const [activeTab, setActiveTab] = useState<'files' | 'wiki'>('files');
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
    const [wikiLoading, setWikiLoading] = useState(false);

    // ─── Wiki 开关 / 已索引文件集合 ──────────────────────────────
    const [wikiEnabled, setWikiEnabled] = useState(false);
    const [wikiFiles, setWikiFiles] = useState<Set<string>>(new Set());

    // 从 localStorage 恢复 wiki 开关状态
    useEffect(() => {
        if (currentProject?.id != null) {
            const saved = getProjectWikiEnable(currentProject.id);
            setWikiEnabled(saved === true);
        } else {
            setWikiEnabled(false);
        }
    }, [currentProject?.id]);

    // Wiki 启用时加载已索引文件列表（通过后台记录的源文件路径）
    const loadWikiFiles = useCallback(async () => {
        if (!currentProject?.id && currentProject?.id !== 0) return;
        try {
            setWikiLoading(true);
            const files = await wikiProcessedFiles(currentProject.id);
            setWikiFiles(new Set(files));
        } catch {
            setWikiFiles(new Set());
        } finally {
            setWikiLoading(false);
        }
    }, [currentProject?.id]);

    // 切换 wiki 开关
    const handleToggleWiki = useCallback((enabled: boolean) => {
        setWikiEnabled(enabled);
        if (currentProject?.id != null) {
            setProjectWikiEnable(currentProject.id, enabled);
        }
    }, [currentProject?.id]);

    // wiki 启用时加载 wiki 文件列表
    useEffect(() => {
        if (wikiEnabled) {
            loadWikiFiles();
        } else {
            setWikiFiles(new Set());
        }
    }, [wikiEnabled, loadWikiFiles]);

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

    // 文件列表加载后，如果 wiki 启用则刷新 wiki 文件列表
    const loadFiles = useCallback(async (showLoading = true) => {
        await loadProjectFiles(showLoading);
        if (wikiEnabled) {
            await loadWikiFiles();
        }
    }, [loadProjectFiles, wikiEnabled, loadWikiFiles]);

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

    // Load files when currentProject changes
    useEffect(() => {
        if (currentProject) {
            loadProjectFiles();
        } else {
            setFiles([]);
        }
        setSelectedFiles(new Set());
        setFileFilter('all');
        setSearchQuery('');
    }, [currentProject, loadProjectFiles]);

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

        const handleChange = (e: MessageEvent) => {
            scheduleRefresh();
            // Notify preview to refresh when the current previewed file changes
            try {
                const data = JSON.parse(e.data);
                if (data.path) {
                    window.dispatchEvent(new CustomEvent('file_watcher_change', {
                        detail: { path: data.path },
                    }));
                }
            } catch { /* ignore parse errors */ }
        };

        source.addEventListener('change', handleChange);
        source.onerror = (error) => {
            console.warn('Project file watcher disconnected:', error);
        };

        return () => {
            source.removeEventListener('change', handleChange);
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

    const syncDataContext = (paths: Set<string>) => {
        const arr = Array.from(paths);
        if (arr.length > 0) {
            mergeDataContextItems?.(buildDataContext(arr));
        } else {
            removeDataContextItemByType?.('file');
        }
    };

    const toggleFileSelection = (path: string) => {
        const updated = new Set(selectedFiles);
        if (updated.has(path)) {
            updated.delete(path);
        } else {
            updated.add(path);
        }
        syncDataContext(updated);
        setSelectedFiles(updated);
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
                } catch (error) {
                    console.error('Failed to batch delete files:', error);
                }
            },
        });
    };

    // ═══════════════════════════════════════════════════════════════
    //  Wiki Build — 任务队列 + 轮询
    // ═══════════════════════════════════════════════════════════════

    const [wikiBuilding, setWikiBuilding] = useState(false);
    const [wikiCancelling, setWikiCancelling] = useState(false);
    const [wikiProgress, setWikiProgress] = useState('');
    const wikiJobIdRef = useRef<string | null>(null);
    const wikiPollTimerRef = useRef<number | null>(null);

    // Stop polling and clear timer
    const stopPolling = useCallback(() => {
        if (wikiPollTimerRef.current !== null) {
            console.log(`[wiki:poll] Stopping poll for job: ${wikiJobIdRef.current}`);
            window.clearInterval(wikiPollTimerRef.current);
            wikiPollTimerRef.current = null;
        }
    }, []);

    // Start polling job status
    const startPolling = useCallback((jobId: string) => {
        stopPolling();
        wikiJobIdRef.current = jobId;
        console.log(`[wiki:poll] Starting poll for job: ${jobId}, interval=${POLL_INTERVAL}ms`);

        wikiPollTimerRef.current = window.setInterval(async () => {
            const state = await wikiJobStatus(jobId);
            console.log(`[wiki:poll] Poll result for ${jobId}:`, state);

            if (!state) {
                // Job cleaned up
                console.log(`[wiki:poll] Job ${jobId} cleaned up, stopping poll`);
                stopPolling();
                setWikiBuilding(false);
                setWikiCancelling(false);
                wikiJobIdRef.current = null;
                loadWikiFiles();
                return;
            }

            setWikiProgress(state.progress);

            switch (state.status) {
                case 'completed':
                    console.log(`[wiki:poll] Job ${jobId} completed, stopping poll`);
                    stopPolling();
                    setWikiBuilding(false);
                    setWikiCancelling(false);
                    wikiJobIdRef.current = null;
                    loadWikiFiles();
                    break;
                case 'failed':
                    console.log(`[wiki:poll] Job ${jobId} failed: ${state.error || 'unknown'}`);
                    stopPolling();
                    setWikiBuilding(false);
                    setWikiCancelling(false);
                    wikiJobIdRef.current = null;
                    break;
                case 'cancelled':
                    console.log(`[wiki:poll] Job ${jobId} cancelled, stopping poll`);
                    stopPolling();
                    setWikiCancelling(true);
                    setWikiProgress(state.progress || 'Cancelled');
                    // Auto-cleanup after 3 seconds so the UI doesn't stay stuck
                    setTimeout(() => {
                        setWikiBuilding(false);
                        setWikiCancelling(false);
                        wikiJobIdRef.current = null;
                    }, 3000);
                    break;
                case 'running':
                case 'pending':
                    // Keep polling
                    break;
            }
        }, POLL_INTERVAL);
    }, [stopPolling, loadWikiFiles]);

    // Cancel current build via POST /api/wiki/cancel
    const abortWikiBuild = useCallback(async () => {
        const jobId = wikiJobIdRef.current;
        console.log(`[wiki:cancel] abortWikiBuild called, jobId=${jobId}`);
        if (jobId) {
            setWikiCancelling(true);
            try {
                await wikiCancel(jobId);
                console.log(`[wiki:cancel] Cancel request sent for job: ${jobId}`);
            } catch (e) {
                console.log(`[wiki:cancel] Cancel request failed for job: ${jobId}`, e);
            }
        }
    }, []);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            stopPolling();
            const jobId = wikiJobIdRef.current;
            if (jobId) {
                console.log(`[wiki:unmount] Cleaning up job: ${jobId}`);
                wikiJobIdRef.current = null;
                wikiCancel(jobId).catch(() => { /* ignore */ });
            }
        };
    }, [stopPolling]);

    const handleAddToWiki = useCallback(async () => {
        if (selectedFiles.size === 0 || typeof currentProject?.id == 'undefined')
            return;

        const filePaths = Array.from(selectedFiles);

        // Clear selection immediately
        setSelectedFiles(new Set());
        removeDataContextItemByType?.('file');

        try {
            await wikiInit(currentProject.id);
        } catch {
            // may already be initialized
        }

        // Cancel previous build if any
        if (wikiJobIdRef.current) {
            wikiCancel(wikiJobIdRef.current).catch(() => { /* ignore */ });
        }
        stopPolling();

        setWikiBuilding(true);
        setWikiCancelling(false);
        setWikiProgress('Preparing...');

        try {
            const jobId = await wikiIngest(currentProject.id, filePaths, provider, model);
            startPolling(jobId);
        } catch (error: any) {
            setWikiBuilding(false);
            setWikiCancelling(false);
            setWikiProgress(`Build failed: ${error.message}`);
        }
    }, [currentProject?.id, selectedFiles, loadWikiFiles, provider, model, stopPolling, startPolling]);

    // ─── Wiki 操作：一键构建全部 ────────────────────────────────

    // ─── Wiki 操作：从 Wiki 移除 ────────────────────────────────
    const [wikiRemoving, setWikiRemoving] = useState(false);

    // ─── Edit Project (settings) ────────────────────────────────
    const [editDialogOpen, setEditDialogOpen] = useState(false);
    const [editProjectName, setEditProjectName] = useState('');
    const [editProjectPath, setEditProjectPath] = useState('');
    const [editingProject, setEditingProject] = useState(false);
    const editFolderInputRef = useRef<HTMLInputElement>(null);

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

    const handleRemoveFromWiki = useCallback(async () => {
        if (selectedFiles.size === 0 || typeof currentProject?.id == 'undefined')
            return;

        const filePaths = Array.from(selectedFiles);
        setWikiRemoving(true);
        try {
            await wikiRemove(currentProject.id, filePaths, provider, model);
            await loadWikiFiles();
            setSelectedFiles(new Set());
        } catch (error: any) {
            console.error('Remove from wiki failed:', error);
        } finally {
            setWikiRemoving(false);
        }
    }, [currentProject?.id, selectedFiles, loadWikiFiles, provider, model]);

    const showUpload = !hideUpload;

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
                        {/* <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                                setActiveTab('wiki');
                            }}
                            style={{ WebkitAppRegion: 'no-drag' as any }}
                            className={cn(
                                'flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-none h-8 border-b-2 -mb-[1px]',
                                activeTab === 'wiki'
                                    ? 'border-primary text-primary'
                                    : 'border-transparent text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-300'
                            )}
                        >
                            <BookOpen className="h-3.5 w-3.5" />
                            Wiki
                            {wikiEnabled && (
                                <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-500 ml-0.5" />
                            )}
                        </Button> */}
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
                                    className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-gray-600 dark:hover:text-slate-300 shrink-0"
                                    title={activeTab === 'wiki' ? t('common.open_wiki_folder', 'Open Wiki Folder') : t('common.open_project_folder', 'Open Project Folder')}
                                >
                                    <ExternalLink className="h-4 w-4" />
                                </button>
                            )}
                            <button
                                onClick={openEditDialog}
                                className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-400 hover:text-gray-600 dark:hover:text-slate-300 shrink-0"
                                title={t('common.project_settings', 'Project Settings')}
                            >
                                <Settings className="h-4 w-4" />
                            </button> */}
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
                            <div className="flex-1 min-h-0 dark:bg-black">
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
                                        onPreviewFile={onPreviewFile}
                                        wikiEnabled={wikiEnabled}
                                        wikiFiles={wikiFiles}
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
                                        onPreviewFile={onPreviewFile}
                                        viewMode={viewMode}
                                        onToggleViewMode={() => setViewMode(m => m === 'list' ? 'tree' : 'list')}
                                    />
                                )}
                            </div>


                        </div>
                    ) : (
                        <WikiTab
                            selectedFiles={Array.from(selectedFiles)}
                            onPreviewFile={onPreviewFile}
                            wikiEnabled={wikiEnabled}
                            onToggleWiki={handleToggleWiki}
                            onWikiFilesChanged={loadWikiFiles}
                        />
                    )}

                    {/* Footer Selected Action */}
                    {selectedFiles.size > 0 && (
                        <div className="flex-shrink-0 py-2 px-3 border-t dark:border-slate-800 space-y-1.5 dark:bg-black">
                            <div className="text-xs text-gray-500 dark:text-slate-400 font-medium">
                                {t('common.selected_count', 'Selected {{count}} files', { count: selectedFiles.size })}
                                {wikiEnabled && (
                                    <span className="ml-2 text-[10px] text-gray-400">
                                        ({countWikiStatus(selectedFiles, wikiFiles, t('wiki:files_wiki_indexed'), t('wiki:files_wiki_unindexed'))})
                                    </span>
                                )}
                            </div>
                            <div className="flex gap-2">
                                {wikiEnabled && !wikiBuilding && getUnindexedCount(selectedFiles, wikiFiles) > 0 && (
                                    <Button
                                        variant="default"
                                        size="sm"
                                        className="flex-1 h-8"
                                        onClick={handleAddToWiki}
                                    >
                                        {t('wiki:files_add_to_wiki', { count: getUnindexedCount(selectedFiles, wikiFiles) })}
                                    </Button>
                                )}
                                {wikiEnabled && !wikiRemoving && getIndexedCount(selectedFiles, wikiFiles) > 0 && (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="flex-1 h-8 border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
                                        onClick={handleRemoveFromWiki}
                                    >
                                        {t('wiki:files_remove_from_wiki', { count: getIndexedCount(selectedFiles, wikiFiles) })}
                                    </Button>
                                )}
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="flex-1 h-8"
                                    onClick={() => setSelectedFiles(new Set())}
                                >
                                    {t('common.cancel', 'Cancel')}
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="shrink-0 h-8 w-8 p-0 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
                                    onClick={() => handleBatchDelete()}
                                    title={t('common.delete_selected', 'Delete') + ` (${selectedFiles.size})`}
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    )}

                    {/* Wiki building progress */}
                    {wikiBuilding && (
                        <div className="flex-shrink-0 py-2 px-3 border-t dark:border-slate-800 bg-white dark:bg-black">
                            <div className="flex items-center gap-2 text-xs text-primary">
                                <Loader2 className="h-3 w-3 animate-spin shrink-0" />
                                <span className="flex-1 truncate">{wikiProgress}</span>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        abortWikiBuild();
                                    }}
                                    disabled={wikiCancelling}
                                    className="h-6 px-2 text-xs text-gray-500 hover:text-red-500 dark:text-slate-400 dark:hover:text-red-400"
                                >
                                    {wikiCancelling ? t('wiki:cancel_wait', 'Please wait...') : t('base:common.cancel', 'Cancel')}
                                </Button>
                            </div>
                            {wikiCancelling && (
                                <div className="mt-1 text-[10px] text-gray-400 dark:text-slate-500 leading-tight">
                                    {t('wiki:cancel_notice', 'Cancellation takes effect after the current operation completes.')}
                                </div>
                            )}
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

                        <div className="space-y-1">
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
                        </div>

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
        </div>
    );
}

// ─── Helpers for wiki status counting ────────────────────

function countWikiStatus(selectedFiles: Set<string>, wikiFiles: Set<string>, indexedLabel: string, unindexedLabel: string): string {
    const indexed = getIndexedCount(selectedFiles, wikiFiles);
    const unindexed = getUnindexedCount(selectedFiles, wikiFiles);
    if (indexed > 0 && unindexed > 0) {
        return `${indexed} ${indexedLabel}, ${unindexed} ${unindexedLabel}`;
    }
    if (indexed > 0) return `${indexed} ${indexedLabel}`;
    return `${unindexed} ${unindexedLabel}`;
}

function getIndexedCount(selected: Set<string>, wikiFiles: Set<string>): number {
    let count = 0;
    selected.forEach(p => { if (wikiFiles.has(p)) count++; });
    return count;
}

function getUnindexedCount(selected: Set<string>, wikiFiles: Set<string>): number {
    let count = 0;
    selected.forEach(p => { if (!wikiFiles.has(p)) count++; });
    return count;
}