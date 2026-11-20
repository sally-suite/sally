import ImageModelConfigs, { ImageCapability, ImageModelConfigsModel } from '../models/image_model_configs';

export interface ResolvedImageModel {
    model: string;
    provider?: string;
    adapter: string;
    capabilities: ImageCapability[];
    baseUrl?: string;
    apiKey?: string;
}

const cache = new Map<string, { data: ImageModelConfigsModel[]; expiresAt: number }>();
const CACHE_TTL = 5 * 60 * 1000;

function rowToResolved(row: ImageModelConfigsModel): ResolvedImageModel {
    const plain = row.get({ plain: true }) as any;
    return {
        model: plain.model,
        provider: plain.provider,
        adapter: plain.adapter || 'openai-generations',
        capabilities: plain.capabilities || ['generate'],
        baseUrl: plain.baseUrl,
        apiKey: plain.apiKey,
    };
}

export async function listImageModels(): Promise<ImageModelConfigsModel[]> {
    const cached = cache.get('all');
    if (cached && Date.now() < cached.expiresAt) return cached.data;
    const list = await ImageModelConfigs.findAll();
    cache.set('all', { data: list, expiresAt: Date.now() + CACHE_TTL });
    return list;
}

export function resetImageModelCache() {
    cache.clear();
}

export function buildImageModelCatalog(list: ImageModelConfigsModel[]) {
    const rows = list.map((r) => r.get({ plain: true }));
    const defaultGenerate = rows.find((r: any) => r.isDefaultGenerate) || null;
    const defaultEdit = rows.find((r: any) => r.isDefaultEdit) || null;
    return { list: rows, defaultGenerate, defaultEdit };
}

export class ImageModelCapabilityError extends Error {
    suggestedModel?: string;
    constructor(message: string, suggestedModel?: string) {
        super(message);
        this.suggestedModel = suggestedModel;
    }
}

export async function resolveImageModel(
    requestedModel: string | undefined,
    isEdit: boolean,
): Promise<ResolvedImageModel> {
    const need: ImageCapability = isEdit ? 'edit' : 'generate';
    const list = await listImageModels();
    const supports = (r: ImageModelConfigsModel) => (r.capabilities || ['generate']).includes(need);

    if (list.length === 0) {
        // No dall-e fallback: enterprise requires explicit Admin configuration.
        throw new ImageModelCapabilityError(
            `No image model configured with capability "${need}". Configure one in Admin → Image models.`,
        );
    }

    if (requestedModel) {
        const row = list.find((m) => m.model === requestedModel);
        if (row) {
            if (!supports(row)) {
                const suggested = list.find((m) => supports(m) && m.isDefaultEdit)?.model
                    || list.find(supports)?.model;
                throw new ImageModelCapabilityError(
                    `Model "${requestedModel}" does not support ${need}`,
                    suggested,
                );
            }
            return rowToResolved(row);
        }
        // LLM often passes legacy ids (dall-e-2, dall-e-3) — ignore when Admin has models.
        requestedModel = undefined;
    }

    const def = list.find((m) => (isEdit ? m.isDefaultEdit : m.isDefaultGenerate) && supports(m));
    if (def) return rowToResolved(def);

    const fallback = list.find(supports);
    if (!fallback) {
        throw new ImageModelCapabilityError(
            `No image model configured with capability "${need}". Configure one in Admin → Image models.`,
        );
    }
    return rowToResolved(fallback);
}
