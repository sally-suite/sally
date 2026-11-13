import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import LeftNavigation from 'chat-list/components/nav-left';
import ChatRender from 'chat-list/components/chat-render';
import { cn } from 'chat-list/lib/utils';
import { Menu, PanelLeftOpen } from 'lucide-react';
import PreviewRender from 'chat-list/components/render-preview';
import ProjectFilesSidebar from 'chat-list/components/project-files-panel/sidebar';
import SkillsPanelSidebar from 'chat-list/components/skills-panel/sidebar';
import FilePreview from 'chat-list/components/file-preview';
import type { PreviewFile } from 'chat-list/components/file-preview/types';
import { getProjectFileService } from 'chat-list/service/file';
import { SallyFileService } from 'chat-list/service/file/sally-file';
import useChatState from 'chat-list/hook/useChatState';
import Tooltip from 'chat-list/components/tooltip';
import { ModeToggle } from 'chat-list/components/mode-toggle';
import LanguageSwitch from 'chat-list/components/language-switch';
import { useTranslation } from 'react-i18next';
import WorkbenchTabBar, { WorkbenchEditorTab } from 'chat-list/components/workbench/tab-bar';
import OnlyOfficeEditor from 'chat-list/components/onlyoffice-editor';
import { getCurrentProjectId, isOnlyOfficeEditablePath } from 'chat-list/utils/onlyoffice-editable';
import { buildDocumentEditUrl } from 'chat-list/utils/document-url';
import { markDocumentEditOpenedFromChat } from 'chat-list/utils/document-workspace-exit';

/** Office 二进制格式 → MIME 类型（pptx/xlsx/doc 等不能按文本读取，必须 readBlob） */
const OFFICE_MIME_MAP: Record<string, string> = {
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    pptm: 'application/vnd.ms-powerpoint.presentation.macroEnabled.12',
    pps: 'application/vnd.ms-powerpoint',
    ppsx: 'application/vnd.openxmlformats-officedocument.presentationml.slideshow',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12',
    doc: 'application/msword',
    docm: 'application/vnd.ms-word.document.macroEnabled.12',
};

/**
 * Office 二进制文件统一按 Blob 读取并生成 blobUrl（与下方 docx 分支同一套路）。
 * 若按 readText 读取会得到 UTF-8 解码后的乱码。
 */
const readOfficePreviewFile = async (
    service: { readBlob: (path: string) => Promise<Blob> },
    path: string,
    name: string,
    ext: string
): Promise<PreviewFile> => {
    const mimeType = OFFICE_MIME_MAP[ext] || 'application/octet-stream';
    const blob = await service.readBlob(path);
    const typedBlob = new Blob([blob], { type: mimeType });
    const blobUrl = URL.createObjectURL(typedBlob);
    return { name, path, content: '', blobUrl, mimeType };
};


export type ChatPageLayoutMode = 'default' | 'tabbed';

/** external = new browser tab (enterprise); tabbed = in-page workbench tabs (legacy POC). */
export type EditorOpenMode = 'none' | 'external' | 'tabbed';

export interface ChatPageProps {
    layoutMode?: ChatPageLayoutMode;
    editorOpenMode?: EditorOpenMode;
}

const WORKSPACE_TAB_ID = 'workspace';

const App = ({ layoutMode = 'default', editorOpenMode = 'none' }: ChatPageProps) => {
    const effectiveLayoutMode =
        editorOpenMode === 'tabbed' ? 'tabbed' : layoutMode;
    const showExternalEditor = editorOpenMode === 'external';
    const { mergeDataContextItems, removeDataContextItemByType, currentProject } = useChatState();
    // 云端项目（客户端双后端模式）：编辑在系统浏览器中打开，不使用 editorTabs
    const isRemoteProject = (currentProject as { backend?: string } | null | undefined)?.backend === 'remote';
     const { t } = useTranslation(['base']);
    const [open, setOpen] = useState(false);
    const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('sally-sidebar-collapsed');
            return saved === 'true';
        }
        return false;
    });
    const [sidebarWidth, setSidebarWidth] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('sally-sidebar-width');
            return saved ? parseInt(saved, 10) : 260;
        }
        return 260;
    });
    const [isDesktop, setIsDesktop] = useState(false);
    const [filePanelOpen, setFilePanelOpen] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('sally-file-panel-open');
            return saved === 'true';
        }
        return true; // default open
    });

    const saveFilePanelState = useCallback((open: boolean) => {
        localStorage.setItem('sally-file-panel-open', String(open));
    }, []);

    // Skill panel state
    const [skillPanelOpen, setSkillPanelOpen] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('sally-skill-panel-open');
            return saved === 'true';
        }
        return false;
    });

    const saveSkillPanelState = useCallback((open: boolean) => {
        localStorage.setItem('sally-skill-panel-open', String(open));
    }, []);

    const skillFileService = useMemo(() => new SallyFileService('skills'), []);

    const projectScopeKey = (proj: { id?: number; backend?: string } | null | undefined) =>
        proj == null || typeof proj.id === 'undefined'
            ? null
            : `${proj.backend || 'local'}:${proj.id}`;

    const prevProjectKeyRef = useRef<string | null>(null);

    useEffect(() => {
        const checkDesktop = () => {
            setIsDesktop(window.innerWidth >= 640);
        };
        checkDesktop();
        window.addEventListener('resize', checkDesktop);
        return () => window.removeEventListener('resize', checkDesktop);
    }, []);

    const handleMouseDown = (e: React.MouseEvent) => {
        e.preventDefault();
        const startX = e.clientX;
        const startWidth = sidebarWidth;

        const handleMouseMove = (moveEvent: MouseEvent) => {
            const newWidth = Math.max(200, Math.min(450, startWidth + (moveEvent.clientX - startX)));
            setSidebarWidth(newWidth);
            localStorage.setItem('sally-sidebar-width', String(newWidth));
        };

        const handleMouseUp = () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
    };

    const currentProjectIdRef = useRef<number | null>(null);

    useEffect(() => {
        prevProjectKeyRef.current = projectScopeKey(currentProject);
        if (currentProject != null && typeof currentProject.id === 'number') {
            currentProjectIdRef.current = currentProject.id;
        }
    }, [currentProject?.id, (currentProject as { backend?: string } | null)?.backend]);

    // project_changed: same project (local vs cloud aware) → toggle panel; switch project → keep open/closed
    const handleProjectChanged = useCallback((e: Event) => {
        const detail = (e as CustomEvent).detail as { id?: number; backend?: string } | undefined;
        const newKey = projectScopeKey(detail);

        if (newKey != null && prevProjectKeyRef.current === newKey) {
            setFilePanelOpen((prev) => {
                const next = !prev;
                saveFilePanelState(next);
                return next;
            });
        }

        prevProjectKeyRef.current = newKey;
        if (detail != null && typeof detail.id === 'number') {
            currentProjectIdRef.current = detail.id;
        }
    }, [saveFilePanelState]);

    useEffect(() => {
        window.addEventListener('project_changed', handleProjectChanged);
        return () => window.removeEventListener('project_changed', handleProjectChanged);
    }, [handleProjectChanged]);

    const handleToggleFilePanel = useCallback(() => {
        setFilePanelOpen(prev => {
            const next = !prev;
            saveFilePanelState(next);
            return next;
        });
    }, [saveFilePanelState]);

    useEffect(() => {
        window.addEventListener('toggle_file_panel', handleToggleFilePanel);
        return () => window.removeEventListener('toggle_file_panel', handleToggleFilePanel);
    }, [handleToggleFilePanel]);

    // Listen to skill_panel_toggle event
    const handleToggleSkillPanel = useCallback(() => {
        setSkillPanelOpen(prev => {
            const next = !prev;
            saveSkillPanelState(next);
            return next;
        });
    }, [saveSkillPanelState]);

    useEffect(() => {
        window.addEventListener('skill_panel_toggle', handleToggleSkillPanel);
        return () => window.removeEventListener('skill_panel_toggle', handleToggleSkillPanel);
    }, [handleToggleSkillPanel]);

    useEffect(() => {
        const loading = document.getElementById('loading');
        if (loading) {
            loading.remove();
        }
    }, []);

    const handleToggleCollapse = useCallback(() => {
        setSidebarCollapsed(prev => {
            const next = !prev;
            localStorage.setItem('sally-sidebar-collapsed', String(next));
            return next;
        });
    }, []);

    // File preview state
    const [previewFile, setPreviewFile] = useState<PreviewFile | null>(null);
    // The path of the file currently being loaded for preview (drives the
    // loading spinner on the file tree node)
    const [previewLoadingPath, setPreviewLoadingPath] = useState<string | null>(null);
    const previewBlobUrlRef = useRef<string | null>(null);

    const revokePreviewBlobUrl = useCallback(() => {
        if (previewBlobUrlRef.current) {
            URL.revokeObjectURL(previewBlobUrlRef.current);
            previewBlobUrlRef.current = null;
        }
    }, []);

    const loadPreviewFile = useCallback(async (path: string) => {
        // Wiki 知识图谱虚拟预览：不对应真实文件，直接设置虚拟预览项
        if (path.split('?')[0].endsWith('.wikigraph')) {
            revokePreviewBlobUrl();
            setPreviewFile({
                name: 'knowledge-graph.wikigraph',
                path,
                content: '',
            });
            return;
        }
        const service = getProjectFileService();
        if (!service) return;
        // Update data context for file preview: remove old file context first, then add new one
        removeDataContextItemByType?.('file');
        mergeDataContextItems?.([{
            type: 'file',
            data: { path },
        }]);
        // Revoke previous blob URL before creating a new one
        revokePreviewBlobUrl();

        const cleanPath = path.split('?')[0];
        const name = cleanPath.split('/').pop() || cleanPath;
        const ext = name.split('.').pop()?.toLowerCase() || '';

        // PDF: read as base64 and create blob URL with correct MIME type for <iframe> preview
        if (ext === 'pdf') {
            try {
                const base64 = await service.readText(path, { encoding: 'base64' });
                const binaryStr = atob(base64);
                const bytes = new Uint8Array(binaryStr.length);
                for (let i = 0; i < binaryStr.length; i++) {
                    bytes[i] = binaryStr.charCodeAt(i);
                }
                const blob = new Blob([bytes], { type: 'application/pdf' });
                const blobUrl = URL.createObjectURL(blob);
                previewBlobUrlRef.current = blobUrl;
                setPreviewFile({
                    name,
                    path,
                    content: '',
                    blobUrl,
                    mimeType: 'application/pdf',
                });
            } catch {
                setPreviewFile({
                    name,
                    path,
                    content: `> ⚠️ Preview not available\n\nFailed to load PDF file.\n\n\`${name}\``,
                });
            }
            return;
        }

        // Image files: read as base64 and create blob URL for ImageRenderer
        const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'];
        if (imageExts.includes(ext)) {
            try {
                const base64 = await service.readText(path, { encoding: 'base64' });
                const binaryStr = atob(base64);
                const bytes = new Uint8Array(binaryStr.length);
                for (let i = 0; i < binaryStr.length; i++) {
                    bytes[i] = binaryStr.charCodeAt(i);
                }
                const mimeMap: Record<string, string> = {
                    jpg: 'image/jpeg',
                    jpeg: 'image/jpeg',
                    png: 'image/png',
                    gif: 'image/gif',
                    bmp: 'image/bmp',
                    webp: 'image/webp',
                    svg: 'image/svg+xml',
                    ico: 'image/x-icon',
                };
                const mimeType = mimeMap[ext] || 'image/png';
                const blob = new Blob([bytes], { type: mimeType });
                const blobUrl = URL.createObjectURL(blob);
                previewBlobUrlRef.current = blobUrl;
                setPreviewFile({
                    name,
                    path,
                    content: '',
                    blobUrl,
                    mimeType,
                });
            } catch {
                setPreviewFile({
                    name,
                    path,
                    content: `> ⚠️ Preview not available\n\nFailed to load image file.\n\n\`${name}\``,
                });
            }
            return;
        }

        // Word files: read as Blob directly and create blob URL for DocxRenderer
        if (ext === 'docx') {
            try {
                const blob = await service.readBlob(path);
                const mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
                const docxBlob = new Blob([blob], { type: mimeType });
                const blobUrl = URL.createObjectURL(docxBlob);
                previewBlobUrlRef.current = blobUrl;
                setPreviewFile({
                    name,
                    path,
                    content: '',
                    blobUrl,
                    mimeType,
                });
            } catch (err) {
                console.error('Failed to read docx blob:', err);
                setPreviewFile({
                    name,
                    path,
                    content: `> ⚠️ Preview not available\n\nFailed to load Word file.\n\n\`${name}\``,
                });
            }
            return;
        }

        // Office 二进制文件（ppt/pptx/xls/xlsx/doc 等）：按 Blob 读取生成 blobUrl，避免 readText 乱码
        if (OFFICE_MIME_MAP[ext]) {
            try {
                const officePreview = await readOfficePreviewFile(service, path, name, ext);
                previewBlobUrlRef.current = officePreview.blobUrl;
                setPreviewFile(officePreview);
            } catch (err) {
                console.error('Failed to read office blob:', err);
                setPreviewFile({
                    name,
                    path,
                    content: `> ⚠️ Preview not available\n\nFailed to load ${ext.toUpperCase()} file.\n\n\`${name}\``,
                });
            }
            return;
        }

        // Binary files that cannot be previewed as text: skip readText and show placeholder
        const binaryExts = ['zip', 'rar', '7z', 'tar', 'gz'];
        if (binaryExts.includes(ext)) {
            setPreviewFile({
                name,
                path,
                content: `> ⚠️ Preview not available\n\nThis file type (${ext.toUpperCase()}) does not support text preview. You can open it with your system default application.\n\n\`${name}\``,
            });
            return;
        }

        // Video files: avoid downloading large files for preview (causes UI freeze)
        const videoExts = ['mp4', 'avi', 'mov', 'mkv', 'flv', 'wmv', 'webm', 'm4v', 'mpg', 'mpeg', 'ts', '3gp', 'ogv'];
        if (videoExts.includes(ext)) {
            setPreviewFile({
                name,
                path,
                content: `> ⎈ Video preview not supported\n\nThis is a video file (${ext.toUpperCase()}). Preview is disabled to avoid downloading large files. You can open it with your system default application.\n\n\`${name}\``,
            });
            return;
        }

        // Large or unknown-format files: check size before attempting text read
        // to avoid downloading large files that would freeze the UI
        const MAX_TEXT_PREVIEW_SIZE = 2 * 1024 * 1024; // 2MB
        try {
            const meta = await service.stat(path);
            if (meta?.size && meta.size > MAX_TEXT_PREVIEW_SIZE) {
                const sizeMB = (meta.size / (1024 * 1024)).toFixed(1);
                setPreviewFile({
                    name,
                    path,
                    content: `> ⚠️ Preview not available\n\nThis file is too large (${sizeMB} MB) to preview. You can open it with your system default application.\n\n\`${name}\``,
                });
                return;
            }
        } catch {
            // stat failed — proceed to try readText anyway
        }

        try {
            const content = await service.readText(path);
            setPreviewFile({ name, path, content });
        } catch (error: any) {
            // File not found (404/500) — show placeholder instead of error
            const isNotFound = error?.message?.includes('ENOENT')
                || error?.statusCode === 404
                || error?.statusCode === 500;
            if (isNotFound) {
                setPreviewFile({
                    name,
                    path,
                    content: `> ⚠️ Page not found\n\n\`${path}\``,
                });
            } else {
                // Other read errors — show placeholder indicating preview is not available
                console.error('Failed to read file for preview:', error);
                setPreviewFile({
                    name,
                    path,
                    content: `> ⚠️ Preview not available\n\nThis file type does not support text preview. You can open it with your system default application.\n\n\`${name}\``,
                });
            }
        }
    }, [revokePreviewBlobUrl]);

    // Public preview handler: tracks the loading state so the file tree node
    // can show a spinner while the file content is being fetched.
    const handlePreviewFile = useCallback(async (path: string) => {
        setPreviewLoadingPath(path);
        try {
            await loadPreviewFile(path);
        } finally {
            // Clear only if no newer load has started
            setPreviewLoadingPath((current) => (current === path ? null : current));
        }
    }, [loadPreviewFile]);

    const handleClosePreview = useCallback(() => {
        revokePreviewBlobUrl();
        setPreviewFile(null);
    }, [revokePreviewBlobUrl]);

    // Cleanup blob URL on unmount
    useEffect(() => {
        return () => {
            revokePreviewBlobUrl();
        };
    }, [revokePreviewBlobUrl]);

    // Handle Wiki internal navigation: [name](wiki/entities/xxx) links in wiki markdown
    const handleWikiNavigate = useCallback(async (e: Event) => {
        const detail = (e as CustomEvent).detail;
        const wikiPath = detail?.path;
        if (!wikiPath) return;

        // Only append .md if not already present: wiki/entities/xxx → wiki/entities/xxx.md
        const fullPath = 'wiki/' + (wikiPath.endsWith('.md') ? wikiPath : wikiPath + '.md');
        await handlePreviewFile(fullPath);
    }, [handlePreviewFile]);

    useEffect(() => {
        window.addEventListener('wiki_navigate', handleWikiNavigate);
        return () => window.removeEventListener('wiki_navigate', handleWikiNavigate);
    }, [handleWikiNavigate]);

    // Auto-refresh preview when server-side file changes (via SSE from FileListViewer)
    useEffect(() => {
        const handler = (e: Event) => {
            const changedPath = (e as CustomEvent).detail?.path;
            if (changedPath && previewFile?.path === changedPath) {
                handlePreviewFile(changedPath);
            }
        };
        window.addEventListener('file_watcher_change', handler);
        return () => window.removeEventListener('file_watcher_change', handler);
    }, [previewFile?.path, handlePreviewFile]);

    // Close file panel but keep the FilePreview open
    const handleCloseFilePanel = useCallback(() => {
        setFilePanelOpen(false);
        saveFilePanelState(false);
    }, [saveFilePanelState]);

    // ──── Skills panel ──────────────────────────────────────────

    const handleSkillPreviewFile = useCallback(async (path: string) => {
        removeDataContextItemByType?.('file');
        mergeDataContextItems?.([{
            type: 'file',
            data: { path },
        }]);
        revokePreviewBlobUrl();

        const cleanPath = path.split('?')[0];
        const name = cleanPath.split('/').pop() || cleanPath;
        const ext = name.split('.').pop()?.toLowerCase() || '';

        // PDF: read as base64 and create blob URL with correct MIME type for <iframe> preview
        if (ext === 'pdf') {
            try {
                const base64 = await skillFileService.readText(path, { encoding: 'base64' });
                const binaryStr = atob(base64);
                const bytes = new Uint8Array(binaryStr.length);
                for (let i = 0; i < binaryStr.length; i++) {
                    bytes[i] = binaryStr.charCodeAt(i);
                }
                const blob = new Blob([bytes], { type: 'application/pdf' });
                const blobUrl = URL.createObjectURL(blob);
                previewBlobUrlRef.current = blobUrl;
                setPreviewFile({ name, path, content: '', blobUrl, mimeType: 'application/pdf' });
            } catch {
                setPreviewFile({ name, path, content: `> ⚠️ Preview not available\n\nFailed to load PDF file.\n\n\`${name}\`` });
            }
            return;
        }

        // Image files
        const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'];
        if (imageExts.includes(ext)) {
            try {
                const base64 = await skillFileService.readText(path, { encoding: 'base64' });
                const binaryStr = atob(base64);
                const bytes = new Uint8Array(binaryStr.length);
                for (let i = 0; i < binaryStr.length; i++) {
                    bytes[i] = binaryStr.charCodeAt(i);
                }
                const mimeMap: Record<string, string> = {
                    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
                    gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp',
                    svg: 'image/svg+xml', ico: 'image/x-icon',
                };
                const mimeType = mimeMap[ext] || 'image/png';
                const blob = new Blob([bytes], { type: mimeType });
                const blobUrl = URL.createObjectURL(blob);
                previewBlobUrlRef.current = blobUrl;
                setPreviewFile({ name, path, content: '', blobUrl, mimeType });
            } catch {
                setPreviewFile({ name, path, content: `> ⚠️ Preview not available\n\nFailed to load image file.\n\n\`${name}\`` });
            }
            return;
        }

        // Word files
        if (ext === 'docx') {
            try {
                const blob = await skillFileService.readBlob(path);
                const mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
                const docxBlob = new Blob([blob], { type: mimeType });
                const blobUrl = URL.createObjectURL(docxBlob);
                previewBlobUrlRef.current = blobUrl;
                setPreviewFile({ name, path, content: '', blobUrl, mimeType });
            } catch {
                setPreviewFile({ name, path, content: `> ⚠️ Preview not available\n\nFailed to load Word file.\n\n\`${name}\`` });
            }
            return;
        }

        // Office 二进制文件（ppt/pptx/xls/xlsx/doc 等）：按 Blob 读取生成 blobUrl，避免 readText 乱码
        if (OFFICE_MIME_MAP[ext]) {
            try {
                const officePreview = await readOfficePreviewFile(skillFileService, path, name, ext);
                previewBlobUrlRef.current = officePreview.blobUrl;
                setPreviewFile(officePreview);
            } catch {
                setPreviewFile({ name, path, content: `> ⚠️ Preview not available\n\nFailed to load ${ext.toUpperCase()} file.\n\n\`${name}\`` });
            }
            return;
        }

        // Binary files
        const binaryExts = ['zip', 'rar', '7z', 'tar', 'gz'];
        if (binaryExts.includes(ext)) {
            setPreviewFile({
                name, path,
                content: `> ⚠️ Preview not available\n\nThis file type (${ext.toUpperCase()}) does not support text preview.\n\n\`${name}\``,
            });
            return;
        }

        // Video files
        const videoExts = ['mp4', 'avi', 'mov', 'mkv', 'flv', 'wmv', 'webm', 'm4v', 'mpg', 'mpeg', 'ts', '3gp', 'ogv'];
        if (videoExts.includes(ext)) {
            setPreviewFile({
                name, path,
                content: `> ⎈ Video preview not supported\n\nThis is a video file (${ext.toUpperCase()}).\n\n\`${name}\``,
            });
            return;
        }

        // Large file check
        const MAX_TEXT_PREVIEW_SIZE = 2 * 1024 * 1024;
        try {
            const meta = await skillFileService.stat(path);
            if (meta?.size && meta.size > MAX_TEXT_PREVIEW_SIZE) {
                const sizeMB = (meta.size / (1024 * 1024)).toFixed(1);
                setPreviewFile({ name, path, content: `> ⚠️ Preview not available\n\nThis file is too large (${sizeMB} MB) to preview.\n\n\`${name}\`` });
                return;
            }
        } catch { /* proceed */ }

        try {
            const content = await skillFileService.readText(path);
            setPreviewFile({ name, path, content });
        } catch {
            setPreviewFile({ name, path, content: `> ⚠️ Preview not available\n\nFailed to read file.\n\n\`${name}\`` });
        }
    }, [skillFileService, revokePreviewBlobUrl, mergeDataContextItems]);

    const handleCloseSkillPanel = useCallback(() => {
        setSkillPanelOpen(false);
        saveSkillPanelState(false);
        setPreviewFile(null);
    }, [saveSkillPanelState]);

    const [editorTabs, setEditorTabs] = useState<WorkbenchEditorTab[]>([]);
    const [activeMainTabId, setActiveMainTabId] = useState(WORKSPACE_TAB_ID);

    const handleOpenInEditor = useCallback((file: PreviewFile) => {
        if (!isOnlyOfficeEditablePath(file.path || file.name)) return;
        // Enterprise default project uses id 0 — must not use `if (!projectId)`.
        const projectId = getCurrentProjectId();
        if (!Number.isFinite(projectId)) return;

        if (showExternalEditor || isRemoteProject) {
            const filePath = file.path || file.name;
            const url = buildDocumentEditUrl(projectId, filePath);
            // 客户端（Electron）：通过 preload 通道在系统默认浏览器中打开，
            // 避免 window.open 在 Electron 里弹出子窗口。
            const electronApi = (window as unknown as { electronAPI?: { openExternal?: (url: string) => Promise<void> } }).electronAPI;
            if (electronApi?.openExternal) {
                void electronApi.openExternal(url);
                markDocumentEditOpenedFromChat();
                return;
            }
            // Avoid `noopener`/`noreferrer` in windowFeatures — browsers return null from window.open
            // even when the tab opened; sever opener on the returned Window instead.
            const tab = window.open(url, '_blank');
            if (tab) {
                markDocumentEditOpenedFromChat();
                tab.opener = null;
            } else {
                // Popup blocked — open in the current tab as fallback.
                window.location.assign(url);
            }
            return;
        }

        const tabId = `oo:${projectId}:${file.path}`;
        setEditorTabs((prev) => {
            if (prev.some((t) => t.id === tabId)) return prev;
            return [...prev, { id: tabId, path: file.path, title: file.name }];
        });
        setActiveMainTabId(tabId);
    }, [showExternalEditor, isRemoteProject]);

    const handleCloseEditorTab = useCallback((tabId: string) => {
        setEditorTabs((prev) => prev.filter((t) => t.id !== tabId));
        setActiveMainTabId((current) => (current === tabId ? WORKSPACE_TAB_ID : current));
    }, []);

    const activeEditorTab = editorTabs.find((t) => t.id === activeMainTabId);
    const activeEditorProjectId = activeEditorTab
        ? Number(activeEditorTab.id.split(':')[1] || getCurrentProjectId())
        : getCurrentProjectId();

    const workspaceMain = (
        <>
            {isDesktop && previewFile && (
                <FilePreview
                    file={previewFile}
                    onClose={handleClosePreview}
                    onPreviewFile={handlePreviewFile}
                    onOpenInEditor={
                        effectiveLayoutMode === 'tabbed' || showExternalEditor || isRemoteProject
                            ? handleOpenInEditor
                            : undefined
                    }
                />
            )}
            <div className="flex-1 flex h-full flex-row justify-center overflow-auto relative dark:bg-black min-w-80">
                <div
                    className="absolute top-0 left-0 right-0 z-50 pointer-events-none"
                    style={{ height: '32px', WebkitAppRegion: 'drag' } as React.CSSProperties}
                />
                {isDesktop && sidebarCollapsed && (
                    <div className="fixed left-0 top-10 z-[60]">
                        <button
                            onClick={handleToggleCollapse}
                            className="p-1.5 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-r-md shadow-sm hover:bg-gray-50 dark:hover:bg-slate-800 text-gray-500 dark:text-slate-400 hover:text-primary transition-colors"
                            style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
                            title="Expand sidebar"
                        >
                            <PanelLeftOpen size={16} />
                        </button>
                    </div>
                )}
                <div className='w-full fixed left-0 top-0 right-0 sm:hidden bg-white dark:bg-black border-b dark:border-slate-800 p-3 z-10 flex items-center gap-2'>
                    <Menu onClick={() => setOpen(!open)} className="cursor-pointer text-gray-600 dark:text-slate-400" />
                    <span className="font-semibold text-sm dark:text-slate-100">Sally</span>
                </div>
                <ChatRender className={cn('h-full flex-1 pt-8 overflow-hidden')} />
                <PreviewRender />
            </div>
        </>
    );

    return (
        <div className="flex flex-row h-screen w-full pl-0 transition-[padding] duration-150" style={{ paddingLeft: isDesktop && !sidebarCollapsed ? `${sidebarWidth}px` : '0px' }}>
            <div className={cn(
                'fixed top-0 left-0 right-0 bottom-0 z-10 bg-gray-600 dark:bg-slate-900/80 transition-all ',
                open ? ' opacity-50' : 'opacity-0',
                open ? '' : ' pointer-events-none'
            )}
                onClick={() => setOpen(false)}></div>

            <div className={cn(
                'fixed top-0 bottom-0 left-0 z-20 transition-all duration-300 sm:transition-none sm:translate-x-0',
                'flex-shrink-0 overflow-x-hidden bg-white dark:bg-black border-r border-gray-200 dark:border-slate-800',
                open ? 'translate-x-0' : '-translate-x-full',
                isDesktop && sidebarCollapsed ? 'sm:-translate-x-full' : ''
            )}
                style={{ width: isDesktop ? `${sidebarWidth}px` : '260px', }}
            >
                <LeftNavigation onOpen={(open) => setOpen(open)} onToggleCollapse={handleToggleCollapse} filePanelOpen={filePanelOpen} skillPanelOpen={skillPanelOpen} />
                {isDesktop && (
                    <div
                        onMouseDown={handleMouseDown}
                        className="absolute top-0 right-0 w-1.5 h-full cursor-col-resize hover:bg-primary/40 active:bg-primary transition-colors z-30"
                    />
                )}
            </div>

            {/* Project Files Sidebar - between left nav and chat */}
            {isDesktop && (
                <ProjectFilesSidebar
                    open={filePanelOpen && !skillPanelOpen}
                    onClose={handleCloseFilePanel}
                    onPreviewFile={handlePreviewFile}
                    previewLoadingPath={previewLoadingPath}
                />
            )}

            {/* Skills Panel Sidebar - between left nav and chat */}
            {isDesktop && (
                <SkillsPanelSidebar
                    open={skillPanelOpen}
                    onClose={handleCloseSkillPanel}
                    onPreviewFile={handleSkillPreviewFile}
                />
            )}

            {effectiveLayoutMode === 'tabbed' ? (
                <div className="flex-1 flex flex-col h-full min-h-0 min-w-0 overflow-hidden">
                    <WorkbenchTabBar
                        workspaceLabel={t('chat.workspace_tab', '工作区')}
                        activeTabId={activeMainTabId}
                        editorTabs={editorTabs}
                        onSelectWorkspace={() => setActiveMainTabId(WORKSPACE_TAB_ID)}
                        onSelectEditor={setActiveMainTabId}
                        onCloseEditor={handleCloseEditorTab}
                    />
                    {activeMainTabId !== WORKSPACE_TAB_ID && activeEditorTab ? (
                        <OnlyOfficeEditor
                            className="flex-1 min-h-0"
                            projectId={activeEditorProjectId}
                            filePath={activeEditorTab.path}
                        />
                    ) : (
                        <div className="flex-1 flex flex-row min-h-0 overflow-hidden">
                            {workspaceMain}
                        </div>
                    )}
                </div>
            ) : (
                workspaceMain
            )}

            <div className=" fixed top-0 right-0 hidden sm:flex items-center gap-1 px-4">
                <div style={{ WebkitAppRegion: 'no-drag' as any }}>
                    <Tooltip tip={t('common.theme', 'Theme')}>
                        <ModeToggle />
                    </Tooltip>
                </div>
                <div style={{ WebkitAppRegion: 'no-drag' as any }}>
                    <Tooltip tip={t('common.change_language', 'Change Language')}>
                        <LanguageSwitch className='mx-0 hover:scale-110 hover:rotate-90 transition-all text-gray-800 dark:text-slate-400' />
                    </Tooltip>
                </div>
            </div>
        </div>
    );
};

export default App;