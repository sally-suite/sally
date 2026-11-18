import OpenAI from 'openai';
import { generateImage as legacyGenerate } from '../image_deepbricks';
import type { ResolvedImageModel } from '../../service/image-model';
import { IGetImagesOptions } from '../../types/image';
import { DEEPBRICKS_API_KEY, DEEPBRICKS_BASE_URL } from '../../constants/llm';

function openaiClient(cfg: ResolvedImageModel) {
    return new OpenAI({
        apiKey: cfg.apiKey || DEEPBRICKS_API_KEY,
        baseURL: cfg.baseUrl || DEEPBRICKS_BASE_URL,
    });
}

function stripB64(input?: string): Buffer | undefined {
    if (!input) return undefined;
    const raw = input.replace(/^data:[^;]+;base64,/, '');
    return Buffer.from(raw, 'base64');
}

export async function dispatchImageGeneration(
    cfg: ResolvedImageModel,
    body: IGetImagesOptions & { images?: { b64_json?: string; mime?: string }[] },
    operation: 'generate' | 'edit',
) {
    const adapter = cfg.adapter || 'openai-generations';
    const model = body.model || cfg.model;
    const prompt = body.prompt || '';

    if (operation === 'generate' || adapter === 'openai-generations') {
        if (operation === 'edit' && adapter === 'openai-generations') {
            throw new Error('This model adapter only supports generate, not edit');
        }
        return legacyGenerate({
            ...body,
            model,
            prompt,
        } as IGetImagesOptions);
    }

    if (adapter === 'openai-edits' || adapter === 'openai-unified') {
        const client = openaiClient(cfg);
        const first = body.images?.[0];
        const imageBuf = stripB64(first?.b64_json);
        if (!imageBuf) throw new Error('Edit requires at least one image in images[]');

        if (operation === 'edit') {
            const result = await client.images.edit({
                model,
                prompt,
                image: await OpenAI.toFile(imageBuf, 'image.png', { type: first?.mime || 'image/png' }),
                n: body.n || 1,
                size: (body.size as any) || '1024x1024',
                response_format: body.response_format || 'b64_json',
            } as any);
            if (result?.data?.[0]?.b64_json) {
                return {
                    created: result.created,
                    data: [{ b64_json: result.data[0].b64_json, revised_prompt: (result.data[0] as any).revised_prompt }],
                };
            }
            if (result?.data?.[0]?.url) {
                return {
                    created: result.created,
                    data: [{ url: result.data[0].url, revised_prompt: (result.data[0] as any).revised_prompt }],
                };
            }
            return { created: result.created, data: [] };
        }
        return legacyGenerate({ ...body, model, prompt } as IGetImagesOptions);
    }

    return legacyGenerate({ ...body, model, prompt } as IGetImagesOptions);
}