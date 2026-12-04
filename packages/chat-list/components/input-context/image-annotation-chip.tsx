import { X } from 'lucide-react';
import { DataContextItem } from 'chat-list/types/plugin';
import type { ImageAnnotationData, ImageAspectRatioData, ImageReferenceData } from 'chat-list/types/context-image';
import React from 'react';

interface Props {
    item: DataContextItem;
    onRemove: () => void;
}

export default function ImageAnnotationChip({ item, onRemove }: Props) {
    let label = 'Image';
    if (item.type === 'image_annotation' && item.data && typeof item.data === 'object') {
        const d = item.data as ImageAnnotationData;
        const name = d.filePath.split('/').pop() || d.filePath;
        label = `${name} (${d.marks.length})`;
    } else if (item.type === 'image_reference' && item.data && typeof item.data === 'object') {
        const d = item.data as ImageReferenceData;
        label = d.filePath.split('/').pop() || d.filePath;
    } else if (item.type === 'image_aspect_ratio' && item.data && typeof item.data === 'object') {
        const d = item.data as ImageAspectRatioData;
        const name = d.filePath.split('/').pop() || d.filePath;
        label = `${name} ${d.aspectRatio}`;
    }

    return (
        <div className="flex flex-row items-center max-w-[180px] h-6 px-1 rounded-sm border border-gray-200 dark:border-border bg-gray-50 dark:bg-secondary flex-shrink-0">
            <div
                className="ml-1 text-gray-600 dark:text-foreground whitespace-nowrap overflow-hidden text-ellipsis text-xs"
                title={typeof item.data === 'object' ? JSON.stringify(item.data) : label}
            >
                {label}
            </div>
            <span className="cursor-pointer ml-1 flex-shrink-0" onClick={onRemove}>
                <X height={14} width={14} className="text-gray-400 dark:text-muted-foreground hover:text-gray-600" />
            </span>
        </div>
    );
}