import type { LucideIcon } from 'lucide-react';
import type { IProject } from 'chat-list/types/api/user';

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