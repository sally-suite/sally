import React, { createContext, useContext } from 'react';
import type { PreviewFile } from 'chat-list/components/file-preview/types';
import type { PreviewStoreKind } from 'chat-list/pages/chat/use-file-preview';
import { CORE_FILES_SOURCE_INSTANCE_ID } from 'chat-list/project-sources/constants';
import type { SourcePreviewHandle, WorkspacePreviewState } from 'chat-list/project-sources/types';

export interface WorkspacePreviewContextValue {
    preview: WorkspacePreviewState | null;
    /** Shared file loader output (core files + wiki pages). Owned by ProjectWorkspaceShell only. */
    previewFile: PreviewFile | null;
    previewLoadingPath: string | null;
    openProjectFilePreview: (path: string, store?: PreviewStoreKind) => void;
    openWorkspacePreview: (state: WorkspacePreviewState) => void;
    replacePreview: (handle: SourcePreviewHandle) => void;
    closePreview: () => void;
    savePreviewFile: (payload: { path: string; content: string }) => Promise<void>;
}

const WorkspacePreviewContext = createContext<WorkspacePreviewContextValue | null>(null);

export function useWorkspacePreview(): WorkspacePreviewContextValue {
    const ctx = useContext(WorkspacePreviewContext);
    if (!ctx) {
        throw new Error('useWorkspacePreview must be used within WorkspacePreviewProvider');
    }
    return ctx;
}

export function useWorkspacePreviewOptional(): WorkspacePreviewContextValue | null {
    return useContext(WorkspacePreviewContext);
}

interface WorkspacePreviewProviderProps {
    value: WorkspacePreviewContextValue;
    children: React.ReactNode;
}

export function WorkspacePreviewProvider(props: WorkspacePreviewProviderProps) {
    const { value, children } = props;
    return (
        <WorkspacePreviewContext.Provider value={value}>
            {children}
        </WorkspacePreviewContext.Provider>
    );
}

export function buildCoreFilePreviewHandle(path: string, store?: PreviewStoreKind) {
    return {
        sourceInstanceId: CORE_FILES_SOURCE_INSTANCE_ID,
        handle: {
            key: `file:${store ?? 'project'}:${path.split('?')[0]}`,
            title: path.split('/').pop(),
            payload: { kind: 'project-file' as const, path, store: store ?? 'project' },
        },
    } satisfies WorkspacePreviewState;
}