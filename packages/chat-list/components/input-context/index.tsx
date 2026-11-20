import React from 'react';
import useChatState from 'chat-list/hook/useChatState';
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
    /** 待添加的图片选区（局部状态，不进 store，避免选图事件触发全局重渲染） */
    pendingImage?: IPendingImage | null;
    /** 点击 Add image：提取选区图片到虚拟文件并入 store */
    onAddImage?: () => Promise<void>;
    /** 取消待添加 chip */
    onCancelPendingImage?: () => void;
}

// 图片类上下文：独立的 selected_image 类型（已提取的路径版）
const isImageItem = (item: DataContextItem): boolean => {
    return item.type === 'selected_image';
};

const isImageAnnotationItem = (item: DataContextItem): boolean => {
    return item.type === 'image_annotation' || item.type === 'image_reference' || item.type === 'image_aspect_ratio';
};

/** 上下文里是否已有相同内容的选中文本项（避免重复选同一段文字时多建 chip） */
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
    const {
        dataContextItems,
        removeDataContextItemByType,
        removeDataContextItemByIndex,
        messages,
        currentProject,
    } = useChatState();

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
        <div className='flex flex-row flex-wrap items-center gap-1 py-1 px-1 w-full text-sm bg-white dark:bg-black border-b dark:border-slate-800 rounded-t-sm'>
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
