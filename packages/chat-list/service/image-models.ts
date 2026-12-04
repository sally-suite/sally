import api from 'chat-list/api/index';

export type ImageModelCapability = 'generate' | 'edit';

export interface ImageModelRow {
    id?: number;
    provider?: string;
    model: string;
    adapter?: string;
    capabilities?: ImageModelCapability[];
    isDefaultGenerate?: boolean;
    isDefaultEdit?: boolean;
    baseUrl?: string;
}

export interface ImageModelCatalog {
    list: ImageModelRow[];
    defaultGenerate?: ImageModelRow | null;
    defaultEdit?: ImageModelRow | null;
}

let cachedCatalog: ImageModelCatalog | null = null;
let loadPromise: Promise<ImageModelCatalog> | null = null;

export async function loadImageModelCatalog(force = false): Promise<ImageModelCatalog> {
    if (!force && cachedCatalog) return cachedCatalog;
    if (!force && loadPromise) return loadPromise;
    loadPromise = (async () => {
        try {
            const data = await (api as any).getImageModels?.({});
            const catalog: ImageModelCatalog = {
                list: data?.list || [],
                defaultGenerate: data?.defaultGenerate || null,
                defaultEdit: data?.defaultEdit || null,
            };
            cachedCatalog = catalog;
            return catalog;
        } catch {
            const empty = { list: [], defaultGenerate: null, defaultEdit: null };
            cachedCatalog = empty;
            return empty;
        } finally {
            loadPromise = null;
        }
    })();
    return loadPromise;
}

export function resolveClientImageModel(
    catalog: ImageModelCatalog,
    isEdit: boolean,
    requestedModel?: string,
): string | undefined {
    const need = isEdit ? 'edit' : 'generate';
    const supports = (m: ImageModelRow) => (m.capabilities || ['generate']).includes(need);

    if (requestedModel) {
        const row = catalog.list.find((m) => m.model === requestedModel);
        if (row && supports(row)) return row.model;
        if (catalog.list.length > 0) requestedModel = undefined;
        else return requestedModel;
    }
    const def = isEdit ? catalog.defaultEdit : catalog.defaultGenerate;
    if (def && supports(def)) return def.model;
    const fallback = catalog.list.find(supports);
    return fallback?.model;
}