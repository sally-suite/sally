import React, { useCallback, useEffect, useRef, useState } from 'react';
import ChatRender from 'chat-list/components/chat-render';
import { cn } from 'chat-list/lib/utils';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import { Panel, PanelGroup, ImperativePanelHandle } from 'react-resizable-panels';
import { ColResizeDragShield } from 'chat-list/components/col-resize-drag-shield';
import { PanelResizeHandleGrip } from 'chat-list/components/panel-resize-handle-grip';
import FilePreview from 'chat-list/components/file-preview';
import { getProjectFileService } from 'chat-list/service/file';
import { SallyFileService } from 'chat-list/service/file/sally-file';
import useChatState from 'chat-list/hook/useChatState';
import WorkbenchTabBar, { WorkbenchEditorTab } from 'chat-list/components/workbench/tab-bar';
import OnlyOfficeEditor from 'chat-list/components/onlyoffice-editor';
import { getCurrentProjectId, isOnlyOfficeEditablePath } from 'chat-list/utils/onlyoffice-editable';
import { buildDocumentEditUrl } from 'chat-list/utils/document-url';
import { markDocumentEditOpenedFromChat } from 'chat-list/utils/document-workspace-exit';
import { useTranslation } from 'react-i18next';
import { useFilePreview, type PreviewStoreKind } from './use-file-preview';

export type ChatPageLayoutMode = 'default' | 'tabbed';

/** external = new browser tab (enterprise); tabbed = in-page workbench tabs (legacy POC). */
export type EditorOpenMode = 'none' | 'external' | 'tabbed';

export interface ChatWorkspaceProps {
    layoutMode?: ChatPageLayoutMode;
    editorOpenMode?: EditorOpenMode;
    /** Override the file service used to resolve preview files (e.g. the
     * skills file service on the skills page). */
    previewResolveService?: () => SallyFileService;
}

const WORKSPACE_TAB_ID = 'workspace';

/**
 * ChatWorkspace — the chat page content.
 *
 * Owns the file-preview + chat split (and the optional OnlyOffice editor tabs)
 * but does NOT own the left navigation — that lives in ChatLayout.
 */
export default function ChatWorkspace({ layoutMode = 'default', editorOpenMode = 'none', previewResolveService }: ChatWorkspaceProps) {
    const effectiveLayoutMode = editorOpenMode === 'tabbed' ? 'tabbed' : layoutMode;
    const { mergeDataContextItems, removeDataContextItemByType, currentProject } = useChatState();
    const isRemoteProject = (currentProject as { backend?: string } | null | undefined)?.backend === 'remote';
    const { t } = useTranslation(['base']);

    const [isDesktop, setIsDesktop] = useState(false);
    const chatPanelRef = useRef<ImperativePanelHandle>(null);
    const [isResizing, setIsResizing] = useState(false);
    const [chatCollapsed, setChatCollapsed] = useState(() => {
        if (typeof window !== 'undefined') {
            return localStorage.getItem('sally-chat-collapsed') === 'true';
        }
        return false;
    });

    useEffect(() => {
        const checkDesktop = () => setIsDesktop(window.innerWidth >= 640);
        checkDesktop();
        window.addEventListener('resize', checkDesktop);
        return () => window.removeEventListener('resize', checkDesktop);
    }, []);

    const skillsFileServiceRef = useRef<SallyFileService | null>(null);
    const resolveProjectService = useCallback(() => getProjectFileService(), []);
    const resolvePreviewService = useCallback(async (path: string, store?: PreviewStoreKind) => {
        if (previewResolveService) return previewResolveService();
        if (store === 'skills') {
            if (!skillsFileServiceRef.current) {
                skillsFileServiceRef.current = new SallyFileService('skills');
            }
            return skillsFileServiceRef.current;
        }
        const service = getProjectFileService();
        if (store === 'project') return service;
        // No explicit store (legacy persisted previews / untagged callers):
        // fall back to probing — both the skills page (~/.Sally via the
        // sally-file API) and a project's own skills/ directory produce
        // paths shaped "skills/...". Prefer the project file when it exists.
        const normalized = path.replace(/^\/+/, '');
        if (normalized.startsWith('skills/') && currentProject?.backend !== 'desktop') {
            try {
                if (await service.exists(path)) return service;
            } catch {
                // Probe unavailable — trust the project service.
                return service;
            }
            if (!skillsFileServiceRef.current) {
                skillsFileServiceRef.current = new SallyFileService('skills');
            }
            return skillsFileServiceRef.current;
        }
        return service;
    }, [previewResolveService, currentProject?.backend]);
    const handleFileSelected = useCallback((path: string) => {
        removeDataContextItemByType?.('file');
        mergeDataContextItems?.([{ type: 'file', data: { path } }]);
    }, [removeDataContextItemByType, mergeDataContextItems]);

    const {
        previewFile,
        previewLoadingPath,
        openPreview,
        closePreview,
        savePreviewFile,
        shouldIgnorePreviewWatcher,
    } = useFilePreview({
        resolveService: resolvePreviewService,
        resolveProject: () => currentProject,
        onFileSelected: handleFileSelected,
    });

    // Expand/collapse file preview panel based on whether content is loaded
    const filePreviewPanelRef = useRef<ImperativePanelHandle>(null);
    useEffect(() => {
        if (!isDesktop) return;
        const panel = filePreviewPanelRef.current;
        if (panel) {
            if (previewFile) panel.expand();
            else panel.collapse();
        }
    }, [isDesktop, previewFile]);

    const handleClosePreview = useCallback(() => {
        closePreview();
        // If chat was collapsed, expand it so one panel still has content
        const panel = chatPanelRef.current;
        if (panel?.isCollapsed()) panel.expand();
    }, [closePreview]);

    // Wiki internal navigation
    useEffect(() => {
        const handler = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            const wikiPath = detail?.path;
            if (!wikiPath) return;
            const fullPath = 'wiki/' + (wikiPath.endsWith('.md') ? wikiPath : wikiPath + '.md');
            void openPreview(fullPath, { store: 'project' });
        };
        window.addEventListener('wiki_navigate', handler);
        return () => window.removeEventListener('wiki_navigate', handler);
    }, [openPreview]);

    // Open preview from sibling panels (e.g. the files sidebar on /files page).
    // The dispatcher passes the backing store kind ('project' | 'skills') in
    // detail.store so the read does not rely on path-prefix guessing.
    useEffect(() => {
        const handler = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            if (detail?.path) void openPreview(detail.path, { store: detail.store });
        };
        window.addEventListener('open_file_preview', handler);
        return () => window.removeEventListener('open_file_preview', handler);
    }, [openPreview]);

    // Auto-refresh preview when server-side file changes
    useEffect(() => {
        const handler = (e: Event) => {
            const changedPath = (e as CustomEvent).detail?.path;
            if (!changedPath || previewFile?.path !== changedPath) return;
            if (shouldIgnorePreviewWatcher(changedPath)) return;
            void openPreview(changedPath);
        };
        window.addEventListener('file_watcher_change', handler);
        return () => window.removeEventListener('file_watcher_change', handler);
    }, [previewFile?.path, openPreview, shouldIgnorePreviewWatcher]);

    const handleToggleChatPanel = useCallback(() => {
        const panel = chatPanelRef.current;
        if (!panel) return;
        if (panel.isCollapsed()) panel.expand();
        else panel.collapse();
    }, []);

    const handleChatCollapse = useCallback(() => {
        setChatCollapsed(true);
        localStorage.setItem('sally-chat-collapsed', 'true');
    }, []);

    const handleChatExpand = useCallback(() => {
        setChatCollapsed(false);
        localStorage.setItem('sally-chat-collapsed', 'false');
    }, []);

    // Editor tabs
    const [editorTabs, setEditorTabs] = useState<WorkbenchEditorTab[]>([]);
    const [activeMainTabId, setActiveMainTabId] = useState(WORKSPACE_TAB_ID);

    const useExternalDocumentEditor = isRemoteProject || editorOpenMode === 'external';
    const showPreviewEditorActions =
        useExternalDocumentEditor || effectiveLayoutMode === 'tabbed';

    const openDocumentInExternalEditor = useCallback((projectId: number, filePath: string) => {
        const url = buildDocumentEditUrl(projectId, filePath);
        const electronApi = (window as unknown as { electronAPI?: { openExternal?: (url: string) => Promise<void> } }).electronAPI;
        if (electronApi?.openExternal) {
            void electronApi.openExternal(url);
            markDocumentEditOpenedFromChat();
            return;
        }
        const tab = window.open(url, '_blank');
        if (tab) {
            markDocumentEditOpenedFromChat();
            tab.opener = null;
        } else {
            window.location.assign(url);
        }
    }, []);

    const handleOpenInEditor = useCallback((file: { name: string; path?: string }) => {
        const filePath = file.path || file.name;
        if (!isOnlyOfficeEditablePath(filePath)) return;
        const fromProject = currentProject?.id;
        const projectId = typeof fromProject === 'number' && Number.isFinite(fromProject)
            ? fromProject
            : getCurrentProjectId();
        if (!Number.isFinite(projectId)) return;

        // External / cloud desktop: open dedicated OnlyOffice edit route
        if (useExternalDocumentEditor) {
            openDocumentInExternalEditor(projectId, filePath);
            return;
        }

        const tabId = `oo:${projectId}:${filePath}`;
        setEditorTabs((prev) => {
            if (prev.some((t) => t.id === tabId)) return prev;
            return [...prev, { id: tabId, path: filePath, title: file.name }];
        });
        setActiveMainTabId(tabId);
    }, [currentProject?.id, useExternalDocumentEditor, openDocumentInExternalEditor]);

    const handleCloseEditorTab = useCallback((tabId: string) => {
        setEditorTabs((prev) => prev.filter((t) => t.id !== tabId));
        setActiveMainTabId((current) => (current === tabId ? WORKSPACE_TAB_ID : current));
    }, []);

    const activeEditorTab = editorTabs.find((t) => t.id === activeMainTabId);
    const activeEditorProjectId = activeEditorTab
        ? Number(activeEditorTab.id.split(':')[1] || getCurrentProjectId())
        : getCurrentProjectId();

    const chatPanelContent = (
        <div className="h-full w-full relative overflow-hidden">
            <ChatRender className={cn('h-full w-full overflow-hidden')} />
        </div>
    );

    const workspaceMain = (
        <PanelGroup direction="horizontal" autoSaveId="sally-workspace-layout" className="h-full w-full min-w-0">
            <Panel
                ref={filePreviewPanelRef}
                id="file-preview"
                order={1}
                defaultSize={45}
                minSize={30}
                collapsible
                collapsedSize={0}
                className="min-w-0"
            >
                {isDesktop && previewFile && (
                    <FilePreview
                        file={previewFile}
                        onClose={handleClosePreview}
                        onPreviewFile={openPreview}
                        onSaveFile={savePreviewFile}
                        onOpenInEditor={
                            showPreviewEditorActions ? handleOpenInEditor : undefined
                        }
                    />
                )}
            </Panel>
            <PanelResizeHandleGrip hidden={!previewFile} onDragging={setIsResizing} />
            <Panel
                ref={chatPanelRef}
                id="chat"
                order={2}
                defaultSize={55}
                minSize={25}
                collapsible
                collapsedSize={0}
                onCollapse={handleChatCollapse}
                onExpand={handleChatExpand}
                className="min-w-0"
            >
                {chatPanelContent}
            </Panel>
        </PanelGroup>
    );

    const workspaceContent = effectiveLayoutMode === 'tabbed' ? (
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
                    {isDesktop ? workspaceMain : <div className="flex-1 min-w-0">{chatPanelContent}</div>}
                </div>
            )}
        </div>
    ) : (
        isDesktop ? workspaceMain : <div className="flex-1 min-w-0 h-full overflow-hidden">{chatPanelContent}</div>
    );

    return (
        <div className="h-full w-full relative overflow-hidden">
            {workspaceContent}

            {isDesktop && (
                <div className={cn(
                    'absolute right-1.5 z-[60] flex items-center px-1.5 pt-1.5',
                    chatCollapsed ? 'top-8' : 'top-0'
                )}>
                    <button
                        onClick={handleToggleChatPanel}
                        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
                        className="p-1.5 rounded-md text-gray-500 hover:text-primary hover:bg-gray-100 dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground transition-colors"
                        title={chatCollapsed ? 'Expand chat' : 'Collapse chat'}
                    >
                        {chatCollapsed ? <PanelRightOpen size={16} /> : <PanelRightClose size={16} />}
                    </button>
                </div>
            )}

            <ColResizeDragShield active={isResizing} />
        </div>
    );
}
