import { X, Check } from 'lucide-react';
import { DataContextItem } from 'chat-list/types/plugin';
import React from 'react';

interface IImageContextChipProps {
    item: DataContextItem;
    onRemove: () => void;
}

/**
 * 已添加的图片上下文 chip：绿色 Check + 虚拟文件路径 + 关闭
 * （data 已是 ![imageN](images/xxx.png) 路径版，存于 store）
 */
export default function ImageContextChip({ item, onRemove }: IImageContextChipProps) {
    const data = typeof item.data === 'string' ? item.data : '';
    const paths: string[] = [];
    const re = /!\[([^\]]*)\]\(([^)]+)\)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(data)) !== null) {
        paths.push(m[2].trim());
    }
    const path = paths.length > 0 ? paths.join(' ') : data;

    return (
        <div
            className='flex flex-row items-center max-w-[160px] h-6 px-1 rounded-sm border border-gray-200 dark:border-border bg-gray-50 dark:bg-secondary flex-shrink-0'
        >
            <Check height={14} width={14} className='text-primary flex-shrink-0' />
            <div
                className='ml-1 text-gray-600 dark:text-foreground whitespace-nowrap overflow-hidden text-ellipsis text-xs'
                title={path || 'Image'}
            >
                {path || 'Image'}
            </div>
            <span className='cursor-pointer ml-1 flex-shrink-0' onClick={onRemove}>
                <X height={14} width={14} className='text-gray-400 dark:text-muted-foreground hover:text-gray-600 dark:hover:text-foreground' />
            </span>
        </div>
    );
}
