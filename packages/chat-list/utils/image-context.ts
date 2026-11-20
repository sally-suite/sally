import type { DataContextItem } from 'chat-list/types/plugin';
import type {
    ImageAnnotationData,
    ImageAnnotationMark,
    ImageAspectRatioData,
    ImageReferenceData,
} from 'chat-list/types/context-image';
import { IMAGE_ASPECT_RATIOS, IMAGE_ASPECT_RATIO_DEFAULT_ID } from 'chat-list/config/image-aspect-ratios';
import { IMAGE_EDIT_PRESETS } from 'chat-list/config/image-edit-presets';

export function buildImageAnnotationHint(data: ImageAnnotationData): string {
    const lines = data.marks.map((m) => formatMarkLine(m));
    const refs = collectMarkReferencePaths(data.marks);
    const refNote = refs.length
        ? `\nMarks marked with "(reference images: ...)" list user-picked reference images. ` +
          `When calling create_images, include ALL of these paths in image_paths together with the image itself: ${refs.join(', ')}. ` +
          'Prompt stays natural language only (no coordinates or box labels).'
        : '';
    return (
        `User marked regions on image "${data.filePath}" (metadata for the assistant only; coordinates are % of width/height, 0–100).\n` +
        lines.join('\n') +
        '\nWhen calling create_images: use image_paths with this file and a plain-language prompt describing what to change (e.g. "replace the animal with a cat, keep background and style"). ' +
        'Do NOT put coordinates, percentages, "annotated point", or "from the left/top" into create_images.prompt. ' +
        'Good prompt example: "Replace the subject with a cute cat; keep layout, text, colors and style unchanged."' +
        refNote
    );
}

/** Reference image paths picked by the user across marks, deduplicated. */
function collectMarkReferencePaths(marks: ImageAnnotationMark[]): string[] {
    const seen = new Set<string>();
    for (const m of marks) {
        for (const p of m.referencePaths || []) {
            if (p) seen.add(p);
        }
    }
    return Array.from(seen);
}

function isFullImagePresetRect(m: ImageAnnotationMark): boolean {
    return Boolean(
        m.presetKey
            && m.kind === 'rect'
            && m.x1 === 0
            && m.y1 === 0
            && m.x2 === 100
            && m.y2 === 100,
    );
}

/** Hint text for the LLM: edit intent only (coordinates stay in `data`, never in prompts). */
function formatMarkLine(m: ImageAnnotationMark): string {
    const preset = m.presetKey
        ? IMAGE_EDIT_PRESETS.find((p) => p.id === m.presetKey)?.promptHint || m.presetKey
        : '';
    const name = m.presetKey
        ? IMAGE_EDIT_PRESETS.find((p) => p.id === m.presetKey)?.defaultLabel || m.presetKey
        : '';
    const c = (m.comment || preset || '').trim();
    const refs = (m.referencePaths || []).filter(Boolean);
    const refSuffix = refs.length ? ` (reference images: ${refs.join(', ')})` : '';
    if (m.kind === 'preset' || (m.presetKey && !m.x && m.x1 == null)) {
        return c ? `- ${name || 'preset'}: ${c}${refSuffix}` : `- ${name || 'preset'}${refSuffix}`;
    }
    if (c) return `- ${c}${refSuffix}`;
    if (name) return `- ${name}${refSuffix}`;
    if (refs.length) return `- marked region${refSuffix}`;
    return `- marked region (describe the change in natural language)`;
}

function getAnnotationData(
    existing: DataContextItem[] | undefined,
    filePath: string,
    projectId?: number,
): ImageAnnotationData {
    const prev = (existing || []).find(
        (it) => it.type === 'image_annotation' && (it.data as ImageAnnotationData)?.filePath === filePath,
    );
    const prevData = (prev?.data as ImageAnnotationData) || { filePath, projectId, marks: [] };
    return {
        filePath,
        projectId: projectId ?? prevData.projectId,
        marks: [...prevData.marks],
    };
}

export function imageAnnotationItemFromData(data: ImageAnnotationData): DataContextItem {
    return {
        type: 'image_annotation',
        data,
        hint: buildImageAnnotationHint(data),
    };
}

function dedupeMarksById(marks: ImageAnnotationMark[]): ImageAnnotationMark[] {
    const byId = new Map<string, ImageAnnotationMark>();
    for (const m of marks) {
        if (m.id) byId.set(m.id, m);
    }
    return Array.from(byId.values());
}

export function mergeImageAnnotationItem(
    existing: DataContextItem[] | undefined,
    filePath: string,
    projectId: number | undefined,
    newMark: ImageAnnotationMark,
): DataContextItem {
    const base = getAnnotationData(existing, filePath, projectId);
    let marks = [...base.marks];
    if (newMark.kind === 'preset' && newMark.presetKey) {
        marks = marks.filter(
            (m) => !(
                (m.kind === 'preset' && m.presetKey === newMark.presetKey)
                || (isFullImagePresetRect(m) && m.presetKey === newMark.presetKey)
            ),
        );
    }
    const data: ImageAnnotationData = {
        ...base,
        marks: dedupeMarksById([...marks, newMark]),
    };
    return imageAnnotationItemFromData(data);
}

export function updateImageAnnotationMark(
    existing: DataContextItem[] | undefined,
    filePath: string,
    projectId: number | undefined,
    markId: string,
    patch: Partial<Pick<ImageAnnotationMark, 'comment' | 'presetKey' | 'referencePaths'>>,
): DataContextItem | null {
    const base = getAnnotationData(existing, filePath, projectId);
    const idx = base.marks.findIndex((m) => m.id === markId);
    if (idx < 0) return null;
    const marks = dedupeMarksById(base.marks.map((m, i) => (i === idx ? { ...m, ...patch } : m)));
    return imageAnnotationItemFromData({ ...base, marks });
}

export function deleteImageAnnotationMark(
    existing: DataContextItem[] | undefined,
    filePath: string,
    projectId: number | undefined,
    markId: string,
): DataContextItem | null {
    const base = getAnnotationData(existing, filePath, projectId);
    const marks = dedupeMarksById(base.marks.filter((m) => m.id !== markId));
    if (marks.length === 0) return null;
    return imageAnnotationItemFromData({ ...base, marks });
}

export function removeImageAnnotationContext(
    existing: DataContextItem[] | undefined,
    filePath: string,
): DataContextItem[] {
    return (existing || []).filter(
        (it) => !(it.type === 'image_annotation' && (it.data as ImageAnnotationData)?.filePath === filePath),
    );
}

export function markLabel(m: ImageAnnotationMark, index: number, refSuffix?: string): string {
    const preset = m.presetKey
        ? IMAGE_EDIT_PRESETS.find((p) => p.id === m.presetKey)?.defaultLabel || m.presetKey
        : '';
    const text = m.comment || preset || `#${index + 1}`;
    let label = text.length > 48 ? `${text.slice(0, 48)}…` : text;
    if (refSuffix) label = `${label} ${refSuffix}`;
    return label;
}

export function imageReferenceContextItem(
    filePath: string,
    projectId?: number,
): DataContextItem {
    const data: ImageReferenceData = { filePath, projectId };
    return {
        type: 'image_reference',
        data,
        hint:
            `The user referenced project image "${filePath}" from the preview. ` +
            'Use create_images with image_paths when editing; prompt = natural language only (no coordinates or box labels).',
    };
}

export function replaceImageAspectRatioItems(
    existing: DataContextItem[] | undefined,
    filePath: string,
    aspectRatio: string,
    projectId?: number,
): DataContextItem[] {
    const rest = (existing || []).filter(
        (it) => !(it.type === 'image_aspect_ratio' && (it.data as ImageAspectRatioData)?.filePath === filePath),
    );
    if (aspectRatio === IMAGE_ASPECT_RATIO_DEFAULT_ID) {
        return rest;
    }
    const opt = IMAGE_ASPECT_RATIOS.find((o) => o.id === aspectRatio);
    return [...rest, imageAspectRatioContextItem(filePath, aspectRatio, projectId, opt?.size)];
}

export function imageAspectRatioContextItem(
    filePath: string,
    aspectRatio: string,
    projectId?: number,
    size?: string,
): DataContextItem {
    const data: ImageAspectRatioData = { filePath, projectId, aspectRatio, size };
    const ratioText = aspectRatio === IMAGE_ASPECT_RATIO_DEFAULT_ID
        ? 'default (keep original proportions)'
        : aspectRatio;
    const sizeHint = size ? ` Preferred output size: ${size}.` : '';
    return {
        type: 'image_aspect_ratio',
        data,
        hint:
            `User set target aspect ratio for image "${filePath}": ${ratioText}.${sizeHint} ` +
            'Apply when using create_images for this file.',
    };
}