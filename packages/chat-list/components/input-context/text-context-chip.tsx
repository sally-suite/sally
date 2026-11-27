import React from 'react';
import { X, Folder, FileText, MousePointerSquareDashed, Mail, TextCursorInput, BookOpen, Library } from 'lucide-react';
import { DataContextItem } from 'chat-list/types/plugin';
import { cn } from 'chat-list/lib/utils';
import api from '@api/index';

/**
 * 根据 context type 返回对应的图标组件
 */
const ContextIcon = ({ type }: { type: string }) => {
    switch (type) {
        case 'project_folder':
            return <Folder height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
        case 'sheet_range':
            return <MousePointerSquareDashed height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
        case 'selected_text':
            return <TextCursorInput height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
        case 'email':
            return <Mail height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
        case 'file':
            return <FileText height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
        case 'wiki_page':
            return <BookOpen height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
        case 'zotero_file':
        case 'zotero_item':
            return <Library height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
        default:
            return <Folder height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
    }
};

/**
 * 从 DataContextItem 提取显示标签
 */
const getItemLabel = (item: DataContextItem): string => {
    if (typeof item.data === 'string') {
        return item.data;
    }
    if (item.data && typeof item.data === 'object') {
        switch (item.type) {
            case 'sheet_range':
                return item.data.address || item.data.activeRange || item.data.current || JSON.stringify(item.data);
            case 'file':
            case 'wiki_page':
            case 'zotero_file':
                return item.data.name || item.data.path || JSON.stringify(item.data);
            case 'zotero_item':
                return item.data.title || JSON.stringify(item.data);
            case 'selected_text':
            case 'email':
                return (item.data as string || '').slice(0, 50) + ((item.data as string || '').length > 50 ? '...' : '');
            case 'project_folder':
                return item.data.path || item.data || '';
            default:
                return JSON.stringify(item.data);
        }
    }
    return '';
};

interface ITextContextChipProps {
    item: DataContextItem;
    currentProject: any;
    onRemove: () => void;
}

/**
 * 文本类上下文 chip：图标 + 文本标签
 */
export default function TextContextChip({ item, currentProject, onRemove }: ITextContextChipProps) {
    const label = getItemLabel(item);

    let onClick: (() => void) | undefined;
    if (item.type === 'project_folder') {
        const path = typeof item.data === 'string' ? item.data : item.data?.path;
        if (path) {
            onClick = () => {
                api.fileOpen({
                    projectId: currentProject?.id,
                    filePath: path,
                });
            };
        }
    }

    return (
        <div
            className='flex flex-row items-center max-w-[120px] h-6 px-1 rounded-sm border border-gray-200 dark:border-border bg-gray-50 dark:bg-secondary flex-shrink-0'
        >
            <ContextIcon type={item.type} />
            <div
                className={cn(
                    'ml-1 text-gray-600 dark:text-foreground whitespace-nowrap overflow-hidden text-ellipsis text-xs',
                    onClick ? 'cursor-pointer hover:underline' : ''
                )}
                onClick={onClick as any}
                title={label}
            >
                {label}
            </div>
            <span className='cursor-pointer ml-1 flex-shrink-0' onClick={onRemove}>
                <X height={14} width={14} className='text-gray-400 dark:text-muted-foreground hover:text-gray-600 dark:hover:text-foreground' />
            </span>
        </div>
    );
}
