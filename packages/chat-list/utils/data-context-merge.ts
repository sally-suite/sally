import type { DataContextItem } from 'chat-list/types/plugin';

/** Stable merge key: one entry per image file for annotation / reference / aspect-ratio. */
export function dataContextItemMergeKey(item: DataContextItem): string {
    const { type, data } = item;
    if (data && typeof data === 'object' && 'filePath' in data) {
        const filePath = (data as { filePath?: string }).filePath;
        if (
            filePath &&
            (type === 'image_annotation' || type === 'image_aspect_ratio' || type === 'image_reference')
        ) {
            return `${type}::${filePath}`;
        }
    }
    return `${type}::${JSON.stringify(data)}`;
}