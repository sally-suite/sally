import type { LucideIcon } from 'lucide-react';
import type { IProject } from 'chat-list/types/api/user';
import type { PreviewStoreKind } from 'chat-list/pages/chat/use-file-preview';

/** Plugin-owned preview payload; Core only forwards opaque handles. */
export type SourcePreviewPayload = unknown;

export interface SourcePreviewHandle {
    key: string;
    title?: string;
    payload: SourcePreviewPayload;
}

export interface ProjectSourceInstance {
    id: string;
    typeId: string;
    title?: string;
    enabled: boolean;
    order: number;
    config: Record<string, unknown>;
    createdAt: string;
    updatedAt: string;
}

export interface ProjectSourcesSnapshot {
    projectRef: string;
    plugins: ProjectSourceInstance[];
}

export interface WorkspacePreviewState {
    sourceInstanceId: string;
    handle: SourcePreviewHandle;
}

export interface ProjectSourcePluginMeta {
    typeId: string;
    version: number;
    labelKey: string;
    /** Shown in the Add source catalog under the title. */
    descriptionKey: string;
    icon: LucideIcon;
    category: 'integration' | 'connector';
    allowMultiple: boolean;
    deletable: true;
}

export type ProjectSourceBuild = 'desk' | 'enter';

export interface ProjectSourceCatalogContext {
    build: ProjectSourceBuild;
    project: IProject;
}

export interface CoreFilesInstancePlaceholder {
    id: 'core:files';
    typeId: 'files';
}

export interface SourceConfigPanelProps {
    project: IProject;
    build: ProjectSourceBuild;
    config: Record<string, unknown>;
    onConfigChange: (config: Record<string, unknown>) => void;
}

export interface SourceConfigValidation {
    ok: boolean;
    messageKey?: string;
}

export interface SourceLibraryPanelProps {
    project: IProject;
    instance: ProjectSourceInstance;
    onClose: () => void;
    onOpenProjectFilePreview: (path: string, store?: PreviewStoreKind) => void;
    previewLoadingPath?: string | null;
}

export type WikiPreviewPayload =
    | { kind: 'wiki-page'; pagePath: string }
    | { kind: 'wiki-graph' };

export type ZoteroPreviewPayload = {
    kind: 'zotero-attachment';
    path: string;
    itemKey?: string;
};

export type EndNotePreviewPayload = {
    kind: 'endnote-attachment';
    path: string;
    recordId?: string;
};

export type BrowserPreviewPayload = {
    kind: 'browser-embed';
};

export interface SourcePreviewPanelProps {
    project: IProject;
    instance: ProjectSourceInstance;
    handle: SourcePreviewHandle;
    onClose: () => void;
    onOpenProjectFilePreview: (path: string, store?: PreviewStoreKind) => void;
    replacePreview: (handle: SourcePreviewHandle) => void;
}