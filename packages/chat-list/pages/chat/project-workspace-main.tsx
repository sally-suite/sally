import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Panel, PanelGroup, ImperativePanelHandle } from 'react-resizable-panels';
import FilePreview from 'chat-list/components/file-preview';
import { ColResizeDragShield } from 'chat-list/components/col-resize-drag-shield';
import { PanelResizeHandleGrip } from 'chat-list/components/panel-resize-handle-grip';
import { WorkspaceListSidebarLayout } from 'chat-list/components/workspace-list-sidebar-layout';
import { SallyFileService } from 'chat-list/service/file/sally-file';
import useChatState from 'chat-list/hook/useChatState';
import { getCurrentProjectId, isOnlyOfficeEditablePath } from 'chat-list/utils/onlyoffice-editable';
import { buildDocumentEditUrl } from 'chat-list/utils/document-url';
import { markDocumentEditOpenedFromChat } from 'chat-list/utils/document-workspace-exit';
import {
    WorkspacePreviewProvider,
    buildCoreFilePreviewHandle,
} from 'chat-list/workspace-preview/context';
import type { WorkspacePreviewState } from 'chat-list/project-sources/types';
import ChatWorkspace, { type EditorOpenMode } from './chat-workspace';
import { useWorkspaceFilePreview } from './use-workspace-file-preview';

export interface ProjectWorkspaceShellProps {
    editorOpenMode?: EditorOpenMode;
    previewResolveService?: () => SallyFileService;
    sidebarStorageKey: string;
    sidebar: React.ReactNode;
}

/**
 * Library workspace shell: preview Provider wraps sidebar + preview host + chat.
 */
export function ProjectWorkspaceShell({
    editorOpenMode = 'external',
    previewResolveService,
    sidebarStorageKey,
    sidebar,
}: ProjectWorkspaceShellProps) {
    const { currentProject } = useChatState();
    const isRemoteProject = (currentProject as { backend?: string } | null | undefined)?.backend === 'remote';
    const [isDesktop, setIsDesktop] = useState(false);
    const [isResizing, setIsResizing] = useState(false);
    const filePreviewPanelRef = useRef<ImperativePanelHandle>(null);
    const chatPanelRef = useRef<ImperativePanelHandle>(null);
    const [previewState, setPreviewState] = useState<WorkspacePreviewState | null>(null);

    useEffect(() => {
        const checkDesktop = () => setIsDesktop(window.innerWidth >= 640);
        checkDesktop();
        window.addEventListener('resize', checkDesktop);
        return () => window.removeEventListener('resize', checkDesktop);
    }, []);

    const {
        previewFile,
        previewLoadingPath,
        openPreview,
        savePreviewFile,
        handleClosePreview,
    } = useWorkspaceFilePreview({
        previewResolveService,
        listenToGlobalPreviewEvents: true,
        isDesktop,
        filePreviewPanelRef,
        chatPanelRef,
    });

    useEffect(() => {
        if (!previewFile) {
            setPreviewState(null);
            return;
        }
        setPreviewState(buildCoreFilePreviewHandle(previewFile.path));
    }, [previewFile]);

    const openProjectFilePreview = useCallback((path: string, store?: 'project' | 'skills') => {
        setPreviewState(buildCoreFilePreviewHandle(path, store));
        void openPreview(path, { store });
    }, [openPreview]);

    const handleClose = useCallback(() => {
        handleClosePreview();
        setPreviewState(null);
    }, [handleClosePreview]);

    const previewContextValue = useMemo(() => ({
        preview: previewState,
        previewLoadingPath,
        openProjectFilePreview,
        closePreview: handleClose,
    }), [previewState, previewLoadingPath, openProjectFilePreview, handleClose]);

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
                    {isDesktop && previewFile && (
                        <FilePreview
                            file={previewFile}
                            onClose={handleClose}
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
                    className="min-w-0"
                >
                    <ChatWorkspace
                        editorOpenMode={editorOpenMode}
                        filePreviewPlacement="delegated"
                        previewResolveService={previewResolveService}
                        chatPanelRef={chatPanelRef}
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