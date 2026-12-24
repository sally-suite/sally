import React from 'react';
import { getProjectSourcePlugin } from 'chat-list/project-sources/registry';
import { findProjectSourcePlugin } from 'chat-list/project-sources/store';
import { projectRefFromProject } from 'chat-list/project-sources/project-ref';
import { CORE_FILES_SOURCE_INSTANCE_ID } from 'chat-list/project-sources/constants';
import type { IProject } from 'chat-list/types/api/user';
import type { SourcePreviewHandle, WorkspacePreviewState } from 'chat-list/project-sources/types';
import type { PreviewStoreKind } from 'chat-list/pages/chat/use-file-preview';

export interface WorkspacePreviewHostProps {
    project: IProject | null | undefined;
    preview: WorkspacePreviewState | null;
    corePreview: React.ReactNode;
    onClose: () => void;
    onOpenProjectFilePreview: (path: string, store?: PreviewStoreKind) => void;
    replacePreview: (handle: SourcePreviewHandle) => void;
}

export function WorkspacePreviewHost(props: WorkspacePreviewHostProps) {
    const {
        project,
        preview,
        corePreview,
        onClose,
        onOpenProjectFilePreview,
        replacePreview,
    } = props;

    if (!preview) return null;

    if (preview.sourceInstanceId === CORE_FILES_SOURCE_INSTANCE_ID) {
        return <>{corePreview}</>;
    }

    const projectRef = projectRefFromProject(project || undefined);
    const instance = projectRef
        ? findProjectSourcePlugin(projectRef, preview.sourceInstanceId)
        : undefined;
    if (!instance || !project) return null;

    const plugin = getProjectSourcePlugin(instance.typeId);
    const Panel = plugin?.PreviewPanel;
    if (!Panel) return null;

    return (
        <Panel
            key={preview.handle.key}
            project={project}
            instance={instance}
            handle={preview.handle}
            onClose={onClose}
            onOpenProjectFilePreview={onOpenProjectFilePreview}
            replacePreview={replacePreview}
        />
    );
}