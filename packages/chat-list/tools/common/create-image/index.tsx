import { ChatState, ITool } from 'chat-list/types/plugin';
import { buildChatMessage, blobToBase64Image } from 'chat-list/utils';
import gpt from '@api/gpt';
import api from 'chat-list/api/index';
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

function base64ToUint8(b64: string): Uint8Array {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
}

/** Aligns with server create-images: project-relative output path; edits follow the first reference image directory. */
function outputRelPath(paths: string[]): string {
    const name = `generated-${Date.now()}.png`;
    const first = (paths[0] || '').replace(/\\/g, '/');
    const dir = first.includes('/') ? first.split('/').slice(0, -1).join('/') : '';
    return dir ? `${dir}/${name}` : name;
}

async function firstToBytes(first: { b64_json?: string; url?: string }): Promise<Uint8Array> {
    if (first.b64_json) {
        return base64ToUint8(first.b64_json);
    }
    if (first.url) {
        try {
            const res = await fetch(first.url);
            if (!res.ok) {
                throw new Error(`HTTP ${res.status}`);
            }
            return new Uint8Array(await res.arrayBuffer());
        } catch {
            // Direct fetch may hit CORS; fall back to /images/proxy (same as image preview)
            const blob = await api.imageProxy(first.url);
            return new Uint8Array(await blob.arrayBuffer());
        }
    }
    throw new Error('empty model response');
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
        (catalog.list.length > 0 ? undefined : model) ||
        'dall-e-3';

    let images: ImageInputRef[] | undefined;
    if (isEdit) {
        try {
            images = await pathsToImageRefs(paths);
        } catch (e: any) {
            const msg = `Task failed: ${e?.message || 'Failed to read reference images'}`;
            appendMsg(buildChatMessage(msg, 'text', 'assistant'));
            return msg;
        }
    }

    try {
        const result: ImageGenerations = await gpt.generateImages({
            prompt,
            n: 1,
            style: (style as any) || 'vivid',
            model: resolvedModel,
            size: (size as any) || '1024x1024',
            response_format: 'b64_json',
            images,
        });

        const first = result?.data?.[0];
        if (!first) {
            throw new Error('empty model response');
        }

        const bytes = await firstToBytes(first);
        const outRel = outputRelPath(paths);
        await getProjectFileService().writeBinary(outRel, bytes, { mkdir: true, overwrite: true });

        const revised = first.revised_prompt ? `\nRevised prompt: ${first.revised_prompt}` : '';
        return (
            `Image saved to "${outRel}". ` +
            `Tell the user they can open it in the file preview; embed with ![image](${outRel}).` +
            revised
        );
    } catch (e: any) {
        const msg = `Task failed: ${e?.message || 'Failed to generate image'}`;
        appendMsg(buildChatMessage(msg, 'text', 'assistant'));
        return msg;
    }
};

export default {
    "name": "create_images",
    "description": "Generate or edit images. Without image_paths: text-to-image. With image_paths: image edit. Output is saved as a PNG in the project; the result message includes the path for markdown preview (![alt](path)). Edit prompts must be natural language only — never include annotation coordinates, rects, or percentages.",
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
                "description": "Optional override: exact Admin image model id; omit for Admin default (do not guess dall-e-2/dall-e-3)."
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
