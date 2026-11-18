import type { DataContextItem } from 'chat-list/types/plugin';
import type { ImageAnnotationData, ImageAnnotationMark, ImageReferenceData } from 'chat-list/types/context-image';
import { IMAGE_EDIT_PRESETS } from 'chat-list/config/image-edit-presets';

export function buildImageAnnotationHint(data: ImageAnnotationData): string {
    const lines = data.marks.map((m) => formatMarkLine(m));
    return (
        `User annotated image "${data.filePath}". Coordinates are percentages of image width/height (0–100).\n` +
        lines.join('\n') +
        '\nUse create_images with image_paths including this file when editing; regions guide intent.'
    );
}

function formatMarkLine(m: ImageAnnotationMark): string {
    const preset = m.presetKey
        ? IMAGE_EDIT_PRESETS.find((p) => p.id === m.presetKey)?.promptHint || m.presetKey
        : '';
    if (m.kind === 'point' && m.x != null && m.y != null) {
        const c = m.comment || preset || '(no comment)';
        return `- point (${m.x.toFixed(1)}, ${m.y.toFixed(1)}): ${c}`;
    }
  if (m.kind === 'rect' && m.x1 != null && m.y1 != null && m.x2 != null && m.y2 != null) {
        const c = m.comment || preset || '(no comment)';
        return `- rect (${m.x1.toFixed(1)},${m.y1.toFixed(1)})-(${m.x2.toFixed(1)},${m.y2.toFixed(1)}): ${c}`;
    }
    return `- mark: ${m.comment || preset || m.presetKey || m.kind}`;
}

export function mergeImageAnnotationItem(
    existing: DataContextItem[] | undefined,
    filePath: string,
    projectId: number | undefined,
    newMark: ImageAnnotationMark,
): DataContextItem {
    const prev = (existing || []).find(
        (it) => it.type === 'image_annotation' && (it.data as ImageAnnotationData)?.filePath === filePath,
    );
    const prevData = (prev?.data as ImageAnnotationData) || { filePath, projectId, marks: [] };
    const data: ImageAnnotationData = {
        filePath,
        projectId: projectId ?? prevData.projectId,
        marks: [...prevData.marks, newMark],
    };
    return {
        type: 'image_annotation',
        data,
        hint: buildImageAnnotationHint(data),
    };
}

export function imageReferenceContextItem(
    filePath: string,
    projectId?: number,
): DataContextItem {
    const data: ImageReferenceData = { filePath, projectId };
    return {
        type: 'image_reference',
        data,
        hint: `The user referenced project image "${filePath}" from the preview. Use create_images with image_paths when editing this image.`,
    };
}