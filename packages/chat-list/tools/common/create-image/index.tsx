


import { ChatState, ITool } from 'chat-list/types/plugin';
import { buildChatMessage, blobToBase64Image } from 'chat-list/utils';
import gpt from '@api/gpt';
import { ImageGenerations, ImageInputRef } from 'chat-list/types/image';
import { getProjectFileService } from 'chat-list/service/file';
import { loadImageModelCatalog, resolveClientImageModel } from 'chat-list/service/image-models';

const MIME_BY_EXT: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    gif: 'image/gif',
};

async function pathsToImageRefs(paths: string[]): Promise<ImageInputRef[]> {
    const service = getProjectFileService();
    const refs: ImageInputRef[] = [];
    for (const rel of paths) {
        const blob = await service.readBlob(rel);
        if (!blob || blob.size === 0) {
            throw new Error(`Image not found or empty: ${rel}`);
        }
        const ext = rel.split('.').pop()?.toLowerCase() || 'png';
        const mime = MIME_BY_EXT[ext] || blob.type || 'image/png';
        const dataUrl = await blobToBase64Image(new Blob([blob], { type: mime }));
        const b64 = dataUrl.replace(/^data:[^;]+;base64,/, '');
        refs.push({ path: rel, b64_json: b64, mime });
    }
    return refs;
}

export const func: ITool['func'] = async ({
    prompt,
    style,
    context,
    image_paths: imagePaths,
    model,
    size,
}: {
    prompt: string;
    style?: string;
    context: ChatState;
    image_paths?: string[];
    model?: string;
    size?: string;
}): Promise<any> => {
    const { appendMsg } = context;
    const paths = Array.isArray(imagePaths) ? imagePaths.filter(Boolean) : [];
    const isEdit = paths.length > 0;

    const catalog = await loadImageModelCatalog();
    const resolvedModel =
        resolveClientImageModel(catalog, isEdit, model) ||
        model ||
        'dall-e-3';

    let images: ImageInputRef[] | undefined;
    if (isEdit) {
        try {
            images = await pathsToImageRefs(paths);
        } catch (e: any) {
            appendMsg(buildChatMessage(e?.message || 'Failed to read reference images', 'text', 'assistant'));
            return 'Task failed';
        }
    }

    const result: ImageGenerations = await gpt.generateImages({
        prompt,
        n: 1,
        style: (style as any) || 'vivid',
        model: resolvedModel,
        size: (size as any) || '1024x1024',
        response_format: 'url',
        images,
    });
    if (result?.data?.[0].b64_json) {
        const content = `![image](data:image/png;base64,${result.data[0].b64_json})`;
        appendMsg(buildChatMessage(content, 'text', 'assistant'));
        return 'Task completed';
    } if (result?.data?.[0].url) {
        const content = `![image](${result.data[0].url})`;
        appendMsg(buildChatMessage(content, 'text', 'assistant'));
        return `Task completed,image link is "${result.data[0].url}", Tell user the image link is valid for one hour.`;
    } else {
        appendMsg(buildChatMessage('Failed to generate image', 'text', 'assistant'));
        return 'Task failed';
    }
};

export default {
    "name": "create_images",
    "description": "Generate or edit images. Without image_paths: text-to-image. With image_paths (project-relative): image edit using reference file(s).",
    "parameters": {
        "type": "object",
        "properties": {
            "prompt": {
                "type": "string",
                "description": `Image generation or edit prompt`
            },
            "image_paths": {
                "type": "array",
                "items": { "type": "string" },
                "description": "Optional project-relative image paths. When provided, performs image edit."
            },
            "model": {
                "type": "string",
                "description": "Optional image model override (must support generate or edit as needed)"
            },
            "size": {
                "type": "string",
                "description": "Optional size, e.g. 1024x1024"
            }
        },
        "required": [
            "prompt"
        ]
    },
    func
} as unknown as ITool;