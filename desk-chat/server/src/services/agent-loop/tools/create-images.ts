/**
 * create_images: generate or edit images via configured image models (Admin → Image models).
 * Saves output into the project/workspace as a PNG and returns the relative path.
 * @module services/agent-loop/tools/create-images
 */

import fs from 'fs/promises';
import path from 'path';
import { registerTool } from '../registry';
import { dispatchImageGeneration } from '../../../llm/image/dispatch';
import { resolveImageModel, ImageModelCapabilityError } from '../../../service/image-model';
import { isImageFile, resolveAgentImagePath, validatePathSafe } from './fs';
import { logImageGen } from '../../../llm/image/debug-log';
import { buildImageEditPromptForApi } from '../../../llm/image/edit-prompt';
import {
    generateImagesViaEnterprise,
    resolveEnterpriseImageTarget,
} from '../../../service/image-generation-proxy';

const MIME_BY_EXT: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    gif: 'image/gif',
};

async function pathsToImageRefs(
    paths: string[],
): Promise<{ path: string; b64_json: string; mime: string; resolvedAbs?: string }[]> {
    const refs: { path: string; b64_json: string; mime: string; resolvedAbs?: string }[] = [];
    for (const rel of paths) {
        const fileName = rel.replace(/\\/g, '/').split('/').pop() || rel;
        if (!isImageFile(fileName)) {
            throw new Error(`Not an image file: ${rel}`);
        }
        let absolutePath: string;
        try {
            absolutePath = await resolveAgentImagePath(rel);
        } catch (e: any) {
            throw new Error(e?.message || `Invalid path: ${rel}`);
        }
        const ext = fileName.split('.').pop()?.toLowerCase() || 'png';
        const mime = MIME_BY_EXT[ext] || 'image/png';
        const b64_json = (await fs.readFile(absolutePath)).toString('base64');
        refs.push({ path: rel, b64_json, mime, resolvedAbs: absolutePath });
    }
    return refs;
}

registerTool({
    definition: {
        name: 'create_images',
        description:
            'Generate or edit images. Without image_paths: text-to-image from prompt. With image_paths (project-relative): edit using reference file(s). Output is saved as a PNG in the project; return value includes the path for markdown preview (![alt](path)).',
        parameters: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description:
                        'Natural-language image description. For edits: describe the desired visual change only — never paste annotation coordinates, rect/point lines, or percentages (the server strips them; models may render them as graphics).',
                },
                image_paths: {
                    type: 'array',
                    items: { type: 'string' },
                    description:
                        'Optional image paths relative to the current project (same as file_read). If only a filename is given, the server searches the project tree.',
                },
                model: {
                    type: 'string',
                    description:
                        'Optional override: must match an Admin → Image models entry exactly. Omit to use the default generate/edit model from Admin (do not guess dall-e-2/dall-e-3).',
                },
                size: {
                    type: 'string',
                    description: 'Optional size, e.g. 1024x1024, 1792x1024, 1024x1792.',
                },
            },
            required: ['prompt'],
        },
    },
    mode: 'server',
    execute: async (args, signal, _ui, ctx) => {
        let prompt = String(args.prompt ?? '').trim();
        if (!prompt) return 'Error: prompt is required';

        const paths = Array.isArray(args.image_paths)
            ? (args.image_paths as unknown[]).map((p) => String(p)).filter(Boolean)
            : [];
        const isEdit = paths.length > 0;
        const model = args.model ? String(args.model) : undefined;
        const size = args.size ? String(args.size) : '1024x1024';

        if (isEdit) {
            const apiPrompt = buildImageEditPromptForApi(prompt);
            logImageGen('create_images.promptSanitize', {
                rawPrompt: prompt,
                apiPrompt,
            });
            prompt = apiPrompt;
        }

        logImageGen('create_images.args', {
            prompt,
            promptLength: prompt.length,
            image_paths: paths,
            modelArg: model,
            size,
            isEdit,
        });

        let images: { path: string; b64_json: string; mime: string }[] | undefined;
        if (isEdit) {
            try {
                images = await pathsToImageRefs(paths);
            } catch (e: any) {
                return `Error: ${e?.message || e}`;
            }
        }

        const kind = isEdit ? 'edit' : 'generation';

        const persistResult = async (first: any): Promise<string> => {
            let buffer: Buffer | null = null;
            if (first?.b64_json) {
                buffer = Buffer.from(String(first.b64_json), 'base64');
            } else if (first?.url) {
                try {
                    const res = await fetch(String(first.url), { signal });
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);
                    buffer = Buffer.from(await res.arrayBuffer());
                } catch (e: any) {
                    return `Failed to download generated image: ${e?.message || e}`;
                }
            }

            if (!buffer?.length) return 'Failed to generate image: empty model response';

            const baseName = `generated-${Date.now()}.png`;
            let outRel = baseName;
            if (paths[0]) {
                const posix = paths[0].replace(/\\/g, '/');
                const dir = posix.includes('/') ? posix.split('/').slice(0, -1).join('/') : '';
                outRel = dir ? `${dir}/${baseName}` : baseName;
            }

            try {
                const abs = validatePathSafe(outRel, { write: true });
                await fs.mkdir(path.dirname(abs), { recursive: true });
                await fs.writeFile(abs, buffer);
            } catch (e: any) {
                return `Image generated but save failed: ${e?.message || e}`;
            }

            const revised = first?.revised_prompt ? `\nRevised prompt: ${first.revised_prompt}` : '';
            return (
                `Image saved to "${outRel}". ` +
                `Tell the user they can open it in the file preview; embed with ![image](${outRel}).` +
                revised
            );
        };

        let cfg;
        try {
            cfg = await resolveImageModel(model, isEdit);
            logImageGen('create_images.resolvedModel', {
                requestedModel: model,
                resolved: {
                    model: cfg.model,
                    provider: cfg.provider,
                    adapter: cfg.adapter,
                    baseUrl: cfg.baseUrl,
                    capabilities: cfg.capabilities,
                    hasApiKey: Boolean(cfg.apiKey),
                },
                loadedImages: images?.map((img) => ({
                    path: img.path,
                    resolvedAbs: (img as any).resolvedAbs,
                    mime: img.mime,
                    b64_json: img.b64_json,
                })),
            });
        } catch (e: any) {
            if (!(e instanceof ImageModelCapabilityError)) {
                return `Error: ${e?.message || e}`;
            }
            // 本地没有满足能力要求的生图模型：若本轮 LLM 走的是企业服务器，
            // 回退到该服务器的统一生图接口（模型与密钥都留在服务端）。
            const target = await resolveEnterpriseImageTarget(ctx?.modelSourceId);
            if (!target) {
                const hint = e.suggestedModel ? ` Try model "${e.suggestedModel}".` : '';
                return `Error: ${e.message}.${hint}`;
            }
            logImageGen('create_images.enterpriseFallback', {
                sourceId: ctx?.modelSourceId,
                requestedModel: model,
                isEdit,
                reason: e.message,
            });
            let remote: any;
            try {
                remote = await generateImagesViaEnterprise({
                    model,
                    prompt,
                    n: 1,
                    size,
                    quality: 'standard',
                    style: 'vivid',
                    response_format: 'b64_json',
                    // 只传图片数据，避免把本地绝对路径发到服务器
                    images: images?.map((img) => ({ b64_json: img.b64_json, mime: img.mime })),
                    sourceId: ctx?.modelSourceId,
                });
            } catch (err: any) {
                return `Image ${kind} failed: ${err?.message || err}`;
            }
            if (!remote || remote.code !== 0) {
                return `Image ${kind} failed: ${remote?.message || 'enterprise image generation failed'}`;
            }
            return persistResult(remote?.data?.data?.[0]);
        }

        let result: any;
        try {
            result = await dispatchImageGeneration(
                cfg,
                {
                    model: cfg.model,
                    prompt,
                    n: 1,
                    size: size as any,
                    quality: 'standard',
                    style: 'vivid',
                    response_format: 'b64_json',
                    images,
                },
                isEdit ? 'edit' : 'generate',
            );
        } catch (e: any) {
            const extra =
                isEdit && (!images || images.length === 0)
                    ? ' (no reference image was loaded — check image_paths and project file location)'
                    : '';
            return `Image ${kind} failed: ${e?.message || e}${extra}`;
        }

        return persistResult(result?.data?.[0]);
    },
});