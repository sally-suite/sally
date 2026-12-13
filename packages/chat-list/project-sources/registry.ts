import type { ComponentType } from 'react';
import type { IProject } from 'chat-list/types/api/user';
import type {
    ProjectSourceCatalogContext,
    ProjectSourceInstance,
    ProjectSourcePluginMeta,
    SourceConfigPanelProps,
    SourceConfigValidation,
    SourceLibraryPanelProps,
    SourcePreviewPanelProps,
} from './types';

/** Full plugin contract — panels wired per type (wiki / zotero / …). */
export interface ProjectSourceUninstallContext {
    project: IProject;
    instance: ProjectSourceInstance;
}

export interface ProjectSourcePlugin {
    meta: ProjectSourcePluginMeta;
    isAvailableInCatalog: (ctx: ProjectSourceCatalogContext) => boolean;
    /** Shown in Add source catalog before creating the instance. */
    ConfigPanel?: ComponentType<SourceConfigPanelProps>;
    validateConfig?: (config: unknown) => SourceConfigValidation;
    LibraryPanel: ComponentType<SourceLibraryPanelProps>;
    PreviewPanel?: ComponentType<SourcePreviewPanelProps>;
    onUninstall?: (ctx: ProjectSourceUninstallContext) => Promise<void> | void;
}

const plugins = new Map<string, ProjectSourcePlugin>();

export function registerProjectSourcePlugin(plugin: ProjectSourcePlugin): void {
    if (plugins.has(plugin.meta.typeId)) {
        console.warn(`[project-sources] duplicate typeId: ${plugin.meta.typeId}`);
    }
    plugins.set(plugin.meta.typeId, plugin);
}

export function getProjectSourcePlugin(typeId: string): ProjectSourcePlugin | undefined {
    return plugins.get(typeId);
}

export function listRegisteredProjectSourcePlugins(): ProjectSourcePlugin[] {
    return [...plugins.values()];
}

export function listCatalogPlugins(ctx: ProjectSourceCatalogContext): ProjectSourcePlugin[] {
    return listRegisteredProjectSourcePlugins().filter((p) => p.isAvailableInCatalog(ctx));
}

export function validateProjectSourceConfig(typeId: string, config: unknown): SourceConfigValidation {
    const plugin = getProjectSourcePlugin(typeId);
    if (plugin?.validateConfig) {
        return plugin.validateConfig(config);
    }
    return { ok: true };
}