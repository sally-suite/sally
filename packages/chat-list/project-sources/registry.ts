import type { ComponentType } from 'react';
import type {
    ProjectSourceCatalogContext,
    ProjectSourcePluginMeta,
    SourceLibraryPanelProps,
} from './types';

/** Full plugin contract — panels wired per type (wiki / zotero / …). */
export interface ProjectSourcePlugin {
    meta: ProjectSourcePluginMeta;
    isAvailableInCatalog: (ctx: ProjectSourceCatalogContext) => boolean;
    LibraryPanel: ComponentType<SourceLibraryPanelProps>;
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