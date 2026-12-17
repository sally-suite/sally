import React, { useCallback, useEffect, useRef, useState } from 'react';
import ChatRender from 'chat-list/components/chat-render';
import { cn } from 'chat-list/lib/utils';
import { Panel, PanelGroup, ImperativePanelHandle } from 'react-resizable-panels';
import { ColResizeDragShield } from 'chat-list/components/col-resize-drag-shield';
import { PanelResizeHandleGrip } from 'chat-list/components/panel-resize-handle-grip';
import FilePreview from 'chat-list/components/file-preview';
import { SallyFileService } from 'chat-list/service/file/sally-file';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import WorkbenchTabBar, { WorkbenchEditorTab } from 'chat-list/components/workbench/tab-bar';
import OnlyOfficeEditor from 'chat-list/components/onlyoffice-editor';
import { getCurrentProjectId, isOnlyOfficeEditablePath } from 'chat-list/utils/onlyoffice-editable';
import { buildDocumentEditUrl } from 'chat-list/utils/document-url';
import { markDocumentEditOpenedFromChat } from 'chat-list/utils/document-workspace-exit';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import useProjectSourcePlugins from 'chat-list/hook/useProjectSourcePlugins';
import BrowserPreviewPanel from 'chat-list/project-sources/plugins/browser/browser-preview-panel';
import { buildBrowserEmbedPreviewHandle } from 'chat-list/project-sources/plugins/browser/browser-preview-handles';
import { resolveEmbeddedBrowserViewSessionId } from 'chat-list/project-sources/plugins/browser/resolve-agent-session-id';
import { hideDeskBrowserSession } from 'chat-list/utils/desk-browser-session';
import {
    BROWSER_EMBED_OPEN_EVENT,
    type BrowserEmbedLocationState,
    type BrowserEmbedOpenDetail,
} from 'chat-list/project-sources/plugins/browser/browser-embed-events';
import { useWorkspaceFilePreview } from './use-workspace-file-preview';
export type ChatPageLayoutMode = 'default' | 'tabbed';

/** external = new browser tab (enterprise); tabbed = in-page workbench tabs (legacy POC). */
export type EditorOpenMode = 'none' | 'external' | 'tabbed';

export type FilePreviewPlacement = 'internal' | 'delegated';

export interface ChatWorkspaceProps {
    layoutMode?: ChatPageLayoutMode;
    editorOpenMode?: EditorOpenMode;
    /** Override the file service used to resolve preview files (e.g. the skills file service). */
    previewResolveService?: () => SallyFileService;
    /**
     * internal — preview beside chat (chat home and library routes).
     * delegated — chat column only; parent owns a separate preview column (e.g. skills shell).
     */
    filePreviewPlacement?: FilePreviewPlacement;
    /** When false, chat preview does not restore sessionStorage (library routes). */
    restoreSessionPreview?: boolean;
}

const WORKSPACE_TAB_ID = 'workspace';

export default function ChatWorkspace(props: ChatWorkspaceProps) {
    if (props.filePreviewPlacement === 'delegated') {
        return <ChatWorkspaceDelegated {...props} />;
    }
    return <ChatWorkspaceWithPreview {...props} />;
}

function ChatWorkspaceDelegated({
    editorOpenMode = 'none',
}: ChatWorkspaceProps) {
    return (
        <ChatWorkspaceFrame
            editorOpenMode={editorOpenMode}
            showPreviewColumn={false}
        />
    );
}

function ChatWorkspaceWithPreview({
    layoutMode = 'default',
    editorOpenMode = 'none',
    previewResolveService,
    restoreSessionPreview = true,
}: ChatWorkspaceProps) {
    const location = useLocation();
    const navigate = useNavigate();
    const currentProject = useProjectStore((s) => s.currentProject);
    const { plugins } = useProjectSourcePlugins();
    const chatPanelRef = useRef<ImperativePanelHandle>(null);
    const filePreviewPanelRef = useRef<ImperativePanelHandle>(null);
    const [isDesktop, setIsDesktop] = useState(false);
    const [browserEmbedInstanceId, setBrowserEmbedInstanceId] = useState<string | null>(null);

    useEffect(() => {
        const checkDesktop = () => setIsDesktop(window.innerWidth >= 640);
        checkDesktop();
        window.addEventListener('resize', checkDesktop);
        return () => window.removeEventListener('resize', checkDesktop);
    }, []);

    const {
        previewFile,
        openPreview,
        savePreviewFile,
        handleClosePreview,
    } = useWorkspaceFilePreview({
        previewResolveService,
        listenToGlobalPreviewEvents: true,
        restoreSessionPreview,
        restoreSessionStore: 'project',
        isDesktop,
        extraPreviewActive: !!browserEmbedInstanceId,
        filePreviewPanelRef,
        chatPanelRef,
    });

    const handleCloseBrowserEmbed = useCallback(() => {
        void hideDeskBrowserSession(resolveEmbeddedBrowserViewSessionId());
        setBrowserEmbedInstanceId(null);
        handleClosePreview();
    }, [handleClosePreview]);

    const openBrowserEmbed = useCallback((instanceId: string, url?: string) => {
        handleClosePreview();
        setBrowserEmbedInstanceId(instanceId);
        if (url) {
            window.dispatchEvent(
                new CustomEvent('sally:browser-history-changed', { detail: { url } }),
            );
        }
    }, [handleClosePreview]);

    useEffect(() => {
        if (previewFile) setBrowserEmbedInstanceId(null);
    }, [previewFile]);

    useEffect(() => {
        const state = location.state as BrowserEmbedLocationState | null;
        const instanceId = state?.browserEmbedInstanceId;
        if (!instanceId) return;
        openBrowserEmbed(instanceId, state?.browserEmbedUrl);
        navigate(location.pathname + location.search + location.hash, {
            replace: true,
            state: null,
        });
    }, [location.pathname, location.search, location.hash, location.state, navigate, openBrowserEmbed]);

    useEffect(() => {
        const handler = (event: Event) => {
            const detail = (event as CustomEvent<BrowserEmbedOpenDetail>).detail;
            if (!detail?.instanceId) return;
            openBrowserEmbed(detail.instanceId, detail.url);
        };
        window.addEventListener(BROWSER_EMBED_OPEN_EVENT, handler);
        return () => window.removeEventListener(BROWSER_EMBED_OPEN_EVENT, handler);
    }, [openBrowserEmbed]);

    useEffect(() => {
        const handler = () => handleCloseBrowserEmbed();
        window.addEventListener('sally:browser-embed-close', handler);
        return () => window.removeEventListener('sally:browser-embed-close', handler);
    }, [handleCloseBrowserEmbed]);

    const browserEmbedInstance = browserEmbedInstanceId
        ? plugins.find((p) => p.id === browserEmbedInstanceId)
        : undefined;

    const previewSlot = isDesktop && browserEmbedInstance && currentProject && browserEmbedInstanceId ? (
        <BrowserPreviewPanel
            project={currentProject}
            instance={browserEmbedInstance}
            handle={buildBrowserEmbedPreviewHandle(browserEmbedInstanceId).handle}
            onClose={handleCloseBrowserEmbed}
            onOpenProjectFilePreview={(path) => { void openPreview(path, { store: 'project' }); }}
            replacePreview={() => {}}
        />
    ) : isDesktop && previewFile ? (
        <FilePreview
            file={previewFile}
            onClose={handleClosePreview}
            onPreviewFile={openPreview}
            onSaveFile={savePreviewFile}
        />
    ) : null;

    return (
        <ChatWorkspaceFrame
            layoutMode={layoutMode}
            editorOpenMode={editorOpenMode}
            chatPanelRef={chatPanelRef}
            showPreviewColumn
            previewSlot={previewSlot}
            previewVisible={!!previewFile || !!browserEmbedInstance}
            filePreviewPanelRef={filePreviewPanelRef}
        />
    );
}

interface ChatWorkspaceFrameProps {
    layoutMode?: ChatPageLayoutMode;
    editorOpenMode?: EditorOpenMode;
    chatPanelRef?: React.RefObject<ImperativePanelHandle | null>;
    showPreviewColumn: boolean;
    previewSlot?: React.ReactNode;
    previewVisible?: boolean;
    filePreviewPanelRef?: React.RefObject<ImperativePanelHandle | null>;
}

function ChatWorkspaceFrame({
    layoutMode = 'default',
    editorOpenMode = 'none',
    chatPanelRef,
    showPreviewColumn,
    previewSlot,
    previewVisible = false,
    filePreviewPanelRef,
}: ChatWorkspaceFrameProps) {
    const effectiveLayoutMode = editorOpenMode === 'tabbed' ? 'tabbed' : layoutMode;
    const currentProject = useProjectStore((s) => s.currentProject);
    const isRemoteProject = (currentProject as { backend?: string } | null | undefined)?.backend === 'remote';
    const { t } = useTranslation(['base']);

    const [isDesktop, setIsDesktop] = useState(false);
    const [isResizing, setIsResizing] = useState(false);

    useEffect(() => {
        const checkDesktop = () => setIsDesktop(window.innerWidth >= 640);
        checkDesktop();
        window.addEventListener('resize', checkDesktop);
        return () => window.removeEventListener('resize', checkDesktop);
    }, []);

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

        if (useExternalDocumentEditor) {
            openDocumentInExternalEditor(projectId, filePath);
            return;
        }

        const tabId = `oo:${projectId}:${filePath}`;
        setEditorTabs((prev) => {
            if (prev.some((item) => item.id === tabId)) return prev;
            return [...prev, { id: tabId, path: filePath, title: file.name }];
        });
        setActiveMainTabId(tabId);
    }, [currentProject?.id, useExternalDocumentEditor, openDocumentInExternalEditor]);

    const handleCloseEditorTab = useCallback((tabId: string) => {
        setEditorTabs((prev) => prev.filter((item) => item.id !== tabId));
        setActiveMainTabId((current) => (current === tabId ? WORKSPACE_TAB_ID : current));
    }, []);

    const activeEditorTab = editorTabs.find((item) => item.id === activeMainTabId);
    const activeEditorProjectId = activeEditorTab
        ? Number(activeEditorTab.id.split(':')[1] || getCurrentProjectId())
        : getCurrentProjectId();

    const chatPanelContent = (
        <div className="h-full w-full relative overflow-hidden">
            <ChatRender className={cn('h-full w-full overflow-hidden')} />
        </div>
    );

    const previewWithEditor = showPreviewColumn && previewSlot && React.isValidElement(previewSlot)
        ? React.cloneElement(previewSlot as React.ReactElement<{
            onOpenInEditor?: (file: { name: string; path?: string }) => void;
        }>, {
            onOpenInEditor: showPreviewEditorActions ? handleOpenInEditor : undefined,
        })
        : previewSlot;

    const workspaceMain = showPreviewColumn && filePreviewPanelRef && chatPanelRef ? (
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
                {previewWithEditor}
            </Panel>
            <PanelResizeHandleGrip hidden={!previewVisible} onDragging={setIsResizing} />
            <Panel
                ref={chatPanelRef}
                id="chat"
                order={2}
                defaultSize={55}
                minSize={25}
                className="min-w-0"
            >
                {chatPanelContent}
            </Panel>
        </PanelGroup>
    ) : (
        <div className="h-full w-full min-w-0 overflow-hidden">
            {chatPanelContent}
        </div>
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
            <ColResizeDragShield active={isResizing} />
        </div>
    );
}