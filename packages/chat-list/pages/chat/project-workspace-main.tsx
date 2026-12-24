import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Panel, PanelGroup, ImperativePanelHandle } from 'react-resizable-panels';
import FilePreview from 'chat-list/components/file-preview';
import { ColResizeDragShield } from 'chat-list/components/col-resize-drag-shield';
import { PanelResizeHandleGrip } from 'chat-list/components/panel-resize-handle-grip';
import { WorkspaceListSidebarLayout } from 'chat-list/components/workspace-list-sidebar-layout';
import { SallyFileService } from 'chat-list/service/file/sally-file';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { getCurrentProjectId, isOnlyOfficeEditablePath } from 'chat-list/utils/onlyoffice-editable';
import { buildDocumentEditUrl } from 'chat-list/utils/document-url';
import { markDocumentEditOpenedFromChat } from 'chat-list/utils/document-workspace-exit';
import { CORE_FILES_SOURCE_INSTANCE_ID } from 'chat-list/project-sources/constants';
import type { PreviewStoreKind } from 'chat-list/pages/chat/use-file-preview';
import type { SourcePreviewHandle, WorkspacePreviewState } from 'chat-list/project-sources/types';
import {
    isCoreFilesRoute,
    isProjectLibraryPath,
    libraryRouteKey,
    parseSourceInstanceIdFromPathname,
} from 'chat-list/utils/chat-project-path';
import useProjectSourcePlugins from 'chat-list/hook/useProjectSourcePlugins';
import { findProjectSourcePlugin } from 'chat-list/project-sources/store';
import { projectRefFromProject } from 'chat-list/project-sources/project-ref';
import { wikiPreviewHandleFromNavigatePath } from 'chat-list/project-sources/plugins/wiki/wiki-preview-handles';
import {
    WorkspacePreviewProvider,
    buildCoreFilePreviewHandle,
} from 'chat-list/workspace-preview/context';
import {
    syncFilePreviewForHandle,
    syncFilePreviewForPluginState,
} from 'chat-list/workspace-preview/preview-handle-sync';
import { WorkspacePreviewHost } from 'chat-list/workspace-preview/host';
import ChatWorkspace, { type EditorOpenMode } from './chat-workspace';
import { useWorkspaceFilePreview } from './use-workspace-file-preview';

export interface ProjectWorkspaceShellProps {
    editorOpenMode?: EditorOpenMode;
    previewResolveService?: () => SallyFileService;
    sidebarStorageKey: string;
    sidebar: React.ReactNode;
}

/**
 * Library shell: single file-preview loader + plugin preview state (WorkspacePreviewHost).
 */
export function ProjectWorkspaceShell({
    editorOpenMode = 'external',
    previewResolveService,
    sidebarStorageKey,
    sidebar,
}: ProjectWorkspaceShellProps) {
    const currentProject = useProjectStore((s) => s.currentProject);
    const { plugins } = useProjectSourcePlugins();
    const location = useLocation();
    const isRemoteProject = (currentProject as { backend?: string } | null | undefined)?.backend === 'remote';
    const [isDesktop, setIsDesktop] = useState(false);
    const [isResizing, setIsResizing] = useState(false);
    const filePreviewPanelRef = useRef<ImperativePanelHandle>(null);
    const chatPanelRef = useRef<ImperativePanelHandle>(null);
    const [pluginPreview, setPluginPreview] = useState<WorkspacePreviewState | null>(null);

    useEffect(() => {
        const checkDesktop = () => setIsDesktop(window.innerWidth >= 640);
        checkDesktop();
        window.addEventListener('resize', checkDesktop);
        return () => window.removeEventListener('resize', checkDesktop);
    }, []);

    const openPreviewRef = useRef<(path: string, opts?: { store?: PreviewStoreKind }) => Promise<void>>(async () => {});
    const closePreviewRef = useRef<() => void>(() => {});
    const openProjectFilePreviewRef = useRef<(path: string, store?: 'project' | 'skills') => void>(() => {});

    const resolveWikiNavigate = useCallback((fullWikiPath: string) => {
        const instanceId = parseSourceInstanceIdFromPathname(location.pathname);
        const projectRef = projectRefFromProject(currentProject || undefined);
        if (!instanceId || !projectRef) return false;
        const inst = findProjectSourcePlugin(projectRef, instanceId);
        if (inst?.typeId !== 'wiki') return false;
        const state = wikiPreviewHandleFromNavigatePath(instanceId, fullWikiPath);
        setPluginPreview(state);
        syncFilePreviewForPluginState(state, (p, o) => openPreviewRef.current(p, o), () => closePreviewRef.current());
        return true;
    }, [location.pathname, currentProject]);

    const {
        previewFile,
        previewLoadingPath,
        openPreview,
        savePreviewFile,
        handleClosePreview,
    } = useWorkspaceFilePreview({
        previewResolveService,
        listenToGlobalPreviewEvents: true,
        listenToOpenFilePreviewEvents: true,
        listenToFileWatcherEvents: true,
        isDesktop,
        filePreviewPanelRef,
        chatPanelRef,
        resolveWikiNavigate,
        onGlobalOpenFromChat: (path, store) => {
            openProjectFilePreviewRef.current(path, store ?? 'project');
        },
        restoreSessionPreview: pluginPreview == null && isCoreFilesRoute(location.pathname),
        restoreSessionStore: 'project',
    });

    openPreviewRef.current = openPreview;
    closePreviewRef.current = handleClosePreview;

    const openProjectFilePreview = useCallback((path: string, store?: 'project' | 'skills') => {
        setPluginPreview(null);
        void openPreview(path, { store });
    }, [openPreview]);
    openProjectFilePreviewRef.current = openProjectFilePreview;

    const openWorkspacePreviewFull = useCallback((state: WorkspacePreviewState) => {
        if (state.sourceInstanceId === CORE_FILES_SOURCE_INSTANCE_ID) {
            const payload = state.handle.payload as { kind?: string; path?: string; store?: PreviewStoreKind };
            if (payload?.kind === 'project-file' && payload.path) {
                openProjectFilePreview(payload.path, payload.store);
                return;
            }
        }
        setPluginPreview(state);
        syncFilePreviewForPluginState(state, openPreview, handleClosePreview);
    }, [handleClosePreview, openProjectFilePreview, openPreview]);

    const replacePreview = useCallback((handle: SourcePreviewHandle) => {
        setPluginPreview((prev) => (prev ? { ...prev, handle } : prev));
        syncFilePreviewForHandle(handle, openPreview, handleClosePreview);
    }, [handleClosePreview, openPreview]);

    const handleClose = useCallback(() => {
        handleClosePreview();
        setPluginPreview(null);
    }, [handleClosePreview]);

    const prevLibraryRouteRef = useRef<string | null>(null);
    useEffect(() => {
        const key = libraryRouteKey(location.pathname);
        if (prevLibraryRouteRef.current !== null && prevLibraryRouteRef.current !== key) {
            handleClose();
        }
        prevLibraryRouteRef.current = key;
    }, [location.pathname, handleClose]);

    const wasOnLibraryRef = useRef(isProjectLibraryPath(location.pathname));
    useEffect(() => {
        const onLibrary = isProjectLibraryPath(location.pathname);
        if (wasOnLibraryRef.current && !onLibrary) {
            handleClose();
        }
        wasOnLibraryRef.current = onLibrary;
    }, [location.pathname, handleClose]);

    useEffect(() => {
        if (!pluginPreview) return;
        if (pluginPreview.sourceInstanceId === CORE_FILES_SOURCE_INSTANCE_ID) return;
        const exists = plugins.some(
            (p) => p.id === pluginPreview.sourceInstanceId && p.enabled,
        );
        if (!exists) handleClose();
    }, [plugins, pluginPreview, handleClose]);

    const previewState = useMemo((): WorkspacePreviewState | null => {
        if (pluginPreview) return pluginPreview;
        if (previewFile) return buildCoreFilePreviewHandle(previewFile.path);
        return null;
    }, [pluginPreview, previewFile]);

    const showPreviewColumn = isDesktop && !!previewState;
    const previewPanelKey = previewState?.handle.key ?? '';

    useEffect(() => {
        if (!isDesktop) return;
        const panel = filePreviewPanelRef.current;
        if (!panel) return;
        const chatPanel = chatPanelRef.current;
        if (previewPanelKey) {
            panel.expand();
            if (chatPanel?.isCollapsed()) chatPanel.expand();
        } else {
            panel.collapse();
        }
    }, [isDesktop, previewPanelKey]);

    const previewContextValue = useMemo(() => ({
        preview: previewState,
        previewFile,
        previewLoadingPath,
        openProjectFilePreview,
        openWorkspacePreview: openWorkspacePreviewFull,
        replacePreview,
        closePreview: handleClose,
        savePreviewFile,
    }), [
        previewState,
        previewFile,
        previewLoadingPath,
        openProjectFilePreview,
        openWorkspacePreviewFull,
        replacePreview,
        handleClose,
        savePreviewFile,
    ]);

    const showPreviewEditorActions = isRemoteProject || editorOpenMode === 'external';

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
        if (showPreviewEditorActions) {
            openDocumentInExternalEditor(projectId, filePath);
        }
    }, [currentProject?.id, showPreviewEditorActions, openDocumentInExternalEditor]);

    const coreFilePreview = previewFile ? (
        <FilePreview
            file={previewFile}
            onClose={handleClose}
            onPreviewFile={openPreview}
            onSaveFile={savePreviewFile}
            onOpenInEditor={
                showPreviewEditorActions ? handleOpenInEditor : undefined
            }
        />
    ) : null;

    const main = (
        <div className="relative h-full w-full overflow-hidden">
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
                    {showPreviewColumn && (
                        <WorkspacePreviewHost
                            project={currentProject}
                            preview={previewState}
                            corePreview={coreFilePreview}
                            onClose={handleClose}
                            onOpenProjectFilePreview={openProjectFilePreview}
                            replacePreview={replacePreview}
                        />
                    )}
                </Panel>
                <PanelResizeHandleGrip hidden={!showPreviewColumn} onDragging={setIsResizing} />
                <Panel
                    ref={chatPanelRef}
                    id="chat"
                    order={2}
                    defaultSize={55}
                    minSize={25}
                    className="min-w-0"
                >
                    <ChatWorkspace
                        editorOpenMode={editorOpenMode}
                        filePreviewPlacement="delegated"
                    />
                </Panel>
            </PanelGroup>
            <ColResizeDragShield active={isResizing} />
        </div>
    );

    return (
        <WorkspacePreviewProvider value={previewContextValue}>
            <WorkspaceListSidebarLayout
                storageKey={sidebarStorageKey}
                sidebar={sidebar}
                main={main}
            />
        </WorkspacePreviewProvider>
    );
}