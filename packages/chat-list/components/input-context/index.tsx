import React from 'react';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { DataContextItem } from 'chat-list/types/plugin';
import TextContextChip from './text-context-chip';
import ImageContextChip from './image-context-chip';
import ImageAnnotationChip from './image-annotation-chip';
import SheetRangeChip from './sheet-range-chip';
import PendingImageChip from './pending-image-chip';

export interface IPendingImage {
    data: string;
}

interface IInputContextProps {
    pendingImage?: IPendingImage | null;
    onAddImage?: () => Promise<void>;
    onCancelPendingImage?: () => void;
}

const isImageItem = (item: DataContextItem): boolean => {
    return item.type === 'selected_image';
};

const isImageAnnotationItem = (item: DataContextItem): boolean => {
    return item.type === 'image_annotation' || item.type === 'image_reference' || item.type === 'image_aspect_ratio';
};

export function hasSelectedTextContext(
    items: DataContextItem[] | undefined,
    text: string
): boolean {
    return (items || []).some((it) => it.type === 'selected_text' && it.data === text);
}

export default function InputContext({
    pendingImage,
    onAddImage,
    onCancelPendingImage,
}: IInputContextProps) {
    const dataContextItems = useComposerStore((s) => s.dataContextItems);
    const removeDataContextItemByType = useComposerStore((s) => s.removeDataContextItemByType);
    const removeDataContextItemByIndex = useComposerStore((s) => s.removeDataContextItemByIndex);
    const currentProject = useProjectStore((s) => s.currentProject);

    const onDeselect = async () => {
        removeDataContextItemByType?.('project_folder');
        removeDataContextItemByType?.('sheet_range');
        removeDataContextItemByType?.('selected_text');
        removeDataContextItemByType?.('selected_image');
        removeDataContextItemByType?.('image_annotation');
        removeDataContextItemByType?.('image_reference');
        removeDataContextItemByType?.('image_aspect_ratio');
        removeDataContextItemByType?.('file');
    };

    const onDeselectItem = async (index: number) => {
        if (removeDataContextItemByIndex) {
            removeDataContextItemByIndex(index);
        }
    };

    if ((!dataContextItems || dataContextItems.length === 0) && !pendingImage) {
        return null;
    }

    return (
        <div className='flex flex-row flex-wrap items-center gap-1 py-1 px-1 w-full text-sm bg-white dark:bg-card border-b dark:border-border rounded-t-sm'>
            {dataContextItems.map((item, index) => {
                return isImageItem(item)
                    ? (
                        <ImageContextChip
                            key={`${item.type}-${index}`}
                            item={item}
                            onRemove={() => onDeselectItem(index)}
                        />
                    )
                    : isImageAnnotationItem(item)
                        ? (
                            <ImageAnnotationChip
                                key={`${item.type}-${index}`}
                                item={item}
                                onRemove={() => onDeselectItem(index)}
                            />
                        )
                    : item.type === 'sheet_range'
                        ? (
                            <SheetRangeChip
                                key={`${item.type}-${index}`}
                                item={item}
                                onRemove={() => onDeselectItem(index)}
                            />
                        )
                        : (
                        <TextContextChip
                            key={`${item.type}-${index}`}
                            item={item}
                            currentProject={currentProject}
                            onRemove={() => onDeselectItem(index)}
                        />
                    );
            })}
            {pendingImage && (
                <PendingImageChip
                    onAdd={onAddImage || (() => Promise.resolve())}
                    onCancel={onCancelPendingImage || (() => { })}
                />
            )}
        </div>
    );
}
