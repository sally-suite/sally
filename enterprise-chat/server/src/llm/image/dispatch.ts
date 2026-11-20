import OpenAI from 'openai';
import type { ResolvedImageModel } from '../../service/image-model';
import { IGetImagesOptions } from '../../types/image';
import { postCompatImagesGenerations } from './siliconflow';
import { postAliyunMultimodalGeneration } from './aliyun-multimodal';
import { postMinimaxH3Image } from './minimax-image';
import { resolveImageEndpoint } from './providers';
import {
    isBailianImageProvider,
    isLegacyDashscopeCompatBaseUrl,
} from '../../constants/bailian-image';
import { logImageGen } from './debug-log';

function openaiClient(cfg: ResolvedImageModel) {
    if (!cfg.apiKey || !cfg.baseUrl) {
        throw new Error('Image API requires apiKey and baseUrl in Admin → Image models');
    }
    return new OpenAI({
        apiKey: cfg.apiKey,
        baseURL: cfg.baseUrl,
    });
}

function normalizeSdkImagesResult(result: any) {
    if (result?.data?.[0]?.b64_json) {
        return {
            created: result.created,
            data: [{ b64_json: result.data[0].b64_json, revised_prompt: result.data[0].revised_prompt }],
        };
    }
    if (result?.data?.[0]?.url) {
        return {
            created: result.created,
            data: [{ url: result.data[0].url, revised_prompt: result.data[0].revised_prompt }],
        };
    }
    return { created: result?.created, data: [] };
}

/** OpenAI SDK path: POST /images/generations via the configured provider. */
async function generateViaOpenAiSdk(
    cfg: ResolvedImageModel,
    body: IGetImagesOptions & { images?: { b64_json?: string; mime?: string }[] },
    model: string,
    prompt: string,
) {
    const client = openaiClient(cfg);
    const result = await client.images.generate({
        prompt,
        model,
        n: body.n || 1,
        size: (body.size as any) || '1024x1024',
        style: body.style,
        quality: body.quality,
        response_format: body.response_format || 'b64_json',
    } as any);
    return normalizeSdkImagesResult(result);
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

    if (
        isBailianImageProvider(cfg.provider)
        && cfg.baseUrl
        && isLegacyDashscopeCompatBaseUrl(cfg.baseUrl)
    ) {
        throw new Error(
            'Bailian image models must not use dashscope.aliyuncs.com/compatible-mode/v1. '
            + 'Set Base URL to your workspace …/api/v1 (Bailian) or …maas.qianwenaiapi.com…/api/v1.',
        );
    }

    const route = resolveImageEndpoint(cfg);

    logImageGen('dispatch', {
        operation,
        adapter,
        model,
        provider: cfg.provider,
        baseUrl: cfg.baseUrl,
        promptLength: prompt.length,
        size: body.size,
        imageRefCount: body.images?.length ?? 0,
        imagePaths: body.images?.map((i) => i.path),
        providerSpec: route.specId,
        endpoint: route.endpoint,
    });

    if (route.endpoint === 'minimax-h3') {
        if (operation === 'edit' && !body.images?.some((i) => i.b64_json)) {
            throw new Error(
                'Image edit requires reference image(s). Ensure create_images was called with image_paths.',
            );
        }
        return postMinimaxH3Image(cfg, body, operation);
    }

    if (route.endpoint === 'dashscope-multimodal') {
        if (operation === 'edit' && !body.images?.[0]?.b64_json) {
            throw new Error(
                'Image edit requires a reference image (images[]). Ensure create_images was called with image_paths.',
            );
        }
        return postAliyunMultimodalGeneration(cfg, body, operation);
    }

    if (route.endpoint === 'compat-generations') {
        if (operation === 'edit' && !body.images?.[0]?.b64_json) {
            throw new Error(
                'Image edit requires a reference image (images[]). Ensure create_images was called with image_paths.',
            );
        }
        return postCompatImagesGenerations(cfg, body, operation);
    }

    // endpoint === 'openai-sdk': OpenAI SDK path, shape driven by the admin adapter.
    if (operation === 'generate' || adapter === 'openai-generations') {
        if (operation === 'edit' && adapter === 'openai-generations') {
            throw new Error('This model adapter only supports generate, not edit');
        }
        return generateViaOpenAiSdk(cfg, body, model, prompt);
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
            return normalizeSdkImagesResult(result);
        }
        return generateViaOpenAiSdk(cfg, body, model, prompt);
    }

    return generateViaOpenAiSdk(cfg, body, model, prompt);
}
