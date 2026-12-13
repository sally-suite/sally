import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Panel, PanelGroup, ImperativePanelHandle } from 'react-resizable-panels';
import FilePreview from 'chat-list/components/file-preview';
import { ColResizeDragShield } from 'chat-list/components/col-resize-drag-shield';
import { PanelResizeHandleGrip } from 'chat-list/components/panel-resize-handle-grip';
import { WorkspaceListSidebarLayout } from 'chat-list/components/workspace-list-sidebar-layout';
import { SallyFileService } from 'chat-list/service/file/sally-file';
import ChatWorkspace from './chat-workspace';
import { useWorkspaceFilePreview } from './use-workspace-file-preview';

export interface SkillsLibraryShellProps {
    sidebarStorageKey: string;
    sidebar: React.ReactNode;
    /** Called when user opens a skill file in the preview column (path without leading slash). */
    onAttachSkillToChat?: (path: string) => void;
}

/**
 * Account-scoped skills library: one preview loader, no project content sources.
 * Sibling to ProjectWorkspaceShell, not a project source plugin.
 */
export function SkillsLibraryShell({
    sidebarStorageKey,
    sidebar,
    onAttachSkillToChat,
}: SkillsLibraryShellProps) {
    const skillFileService = useMemo(() => new SallyFileService('skills'), []);
    const previewResolveService = useCallback(() => skillFileService, [skillFileService]);

    const [isDesktop, setIsDesktop] = useState(false);
    const [isResizing, setIsResizing] = useState(false);
    const filePreviewPanelRef = useRef<ImperativePanelHandle>(null);
    const chatPanelRef = useRef<ImperativePanelHandle>(null);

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
        listenToGlobalPreviewEvents: false,
        restoreSessionPreview: true,
        restoreSessionStore: 'skills',
        isDesktop,
        filePreviewPanelRef,
        chatPanelRef,
    });

    const openSkillsPreview = useCallback((rawPath: string) => {
        const path = rawPath.replace(/^\/+/, '');
        onAttachSkillToChat?.(path);
        void openPreview(path, { store: 'skills' });
    }, [onAttachSkillToChat, openPreview]);

    const showPreviewColumn = isDesktop && !!previewFile;

    useEffect(() => {
        if (!isDesktop) return;
        const panel = filePreviewPanelRef.current;
        if (!panel) return;
        const chatPanel = chatPanelRef.current;
        if (previewFile) {
            panel.expand();
            if (chatPanel?.isCollapsed()) chatPanel.expand();
        } else {
            panel.collapse();
        }
    }, [isDesktop, previewFile]);

    const sidebarWithPreview = useMemo(() => {
        if (!React.isValidElement(sidebar)) return sidebar;
        return React.cloneElement(sidebar as React.ReactElement<{
            onPreviewFile?: (path: string) => void;
            previewLoadingPath?: string | null;
        }>, {
            onPreviewFile: openSkillsPreview,
            previewLoadingPath,
        });
    }, [sidebar, openSkillsPreview, previewLoadingPath]);

    const main = (
        <div className="relative h-full w-full overflow-hidden">
            <PanelGroup direction="horizontal" autoSaveId="sally-skills-workspace-layout" className="h-full w-full min-w-0">
                <Panel
                    ref={filePreviewPanelRef}
                    id="skills-file-preview"
                    order={1}
                    defaultSize={45}
                    minSize={30}
                    collapsible
                    collapsedSize={0}
                    className="min-w-0"
                >
                    {showPreviewColumn && previewFile ? (
                        <FilePreview
                            file={previewFile}
                            onClose={handleClosePreview}
                            onPreviewFile={(path) => void openPreview(path.replace(/^\/+/, ''), { store: 'skills' })}
                            onSaveFile={savePreviewFile}
                        />
                    ) : null}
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
                        editorOpenMode="external"
                        filePreviewPlacement="delegated"
                    />
                </Panel>
            </PanelGroup>
            <ColResizeDragShield active={isResizing} />
        </div>
    );

    return (
        <WorkspaceListSidebarLayout
            storageKey={sidebarStorageKey}
            sidebar={sidebarWithPreview}
            main={main}
        />
    );
}