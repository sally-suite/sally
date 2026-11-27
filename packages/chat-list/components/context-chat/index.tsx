
import React from 'react';
import { Folder, FileText, MousePointerSquareDashed, Mail, TextCursorInput, Image as ImageIcon, BookOpen, Library, MessageSquarePlus } from 'lucide-react';
import { DataContextItem } from 'chat-list/types/plugin';

const ContextIcon = ({ type }: { type: string }) => {
    switch (type) {
        case 'project_folder':
            return <Folder height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
        case 'sheet_range':
            return <MousePointerSquareDashed height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
        case 'selected_text':
            return <TextCursorInput height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
        case 'selected_image':
            return <ImageIcon height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
        case 'email':
            return <Mail height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
        case 'file':
            return <FileText height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
        case 'wiki_page':
            return <BookOpen height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
        case 'zotero_file':
        case 'zotero_item':
            return <Library height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
        case 'html_annotation':
        case 'image_annotation':
        case 'image_reference':
        case 'image_aspect_ratio':
            return <MessageSquarePlus height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
        default:
            return <Folder height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />;
    }
};

const getItemLabel = (item: DataContextItem): string => {
    if (typeof item.data === 'string') {
        return item.data;
    }
    if (item.data && typeof item.data === 'object') {
        switch (item.type) {
            case 'sheet_range':
                return item.data.activeRange || item.data.current || JSON.stringify(item.data);
            case 'file':
            case 'wiki_page':
            case 'zotero_file':
                return item.data.name || item.data.path || JSON.stringify(item.data);
            case 'zotero_item':
                return item.data.title || JSON.stringify(item.data);
            case 'selected_text':
            case 'selected_image':
            case 'email':
                return ((item.data as string) || '').slice(0, 50) + (((item.data as string) || '').length > 50 ? '...' : '');
            case 'project_folder':
                return item.data.path || item.data || '';
            case 'html_annotation': {
                const tag = item.data.tagName ? `<${item.data.tagName}>` : 'element';
                const c = item.data.comment || '';
                const short = c.length > 28 ? `${c.slice(0, 28)}…` : c;
                return `${tag} ${short}`.trim() || item.data.selector || item.data.filePath || '';
            }
            case 'image_annotation': {
                const path = item.data.filePath || '';
                const marks = item.data.marks || [];
                const name = path.split('/').pop() || path;
                if (!marks.length) return name;
                const preview = marks
                    .slice(0, 2)
                    .map((m: { comment?: string }, i: number) => m.comment?.trim() || `#${i + 1}`)
                    .join(' · ');
                const extra = marks.length > 2 ? ` +${marks.length - 2}` : '';
                return `${name}: ${preview}${extra}`;
            }
            case 'image_reference':
                return item.data.filePath?.split('/').pop() || item.data.filePath || 'Image';
            case 'image_aspect_ratio': {
                const path = item.data.filePath || '';
                const name = path.split('/').pop() || path;
                return `${name} ${item.data.aspectRatio || ''}`.trim();
            }
            default:
                return JSON.stringify(item.data);
        }
    }
    return '';
};

export default function ContextChat({ content = '', items }: { content?: string; items?: DataContextItem[] }) {
    // 有结构化数据时优先展示结构化内容
    if (items && items.length > 0) {
        return (
            <div className='flex flex-row flex-wrap items-center gap-1 py-1 px-2 w-full text-sm bg-[#f0f1f5] dark:bg-secondary border-b dark:border-border justify-start rounded-tl-sm'>
                {items.map((item, index) => {
                    const label = getItemLabel(item);
                    return (
                        <div
                            key={`${item.type}-${index}`}
                            className='flex flex-row items-center max-w-[150px] h-5 px-1 rounded-sm border border-gray-200 dark:border-border bg-gray-50 dark:bg-muted flex-shrink-0'
                        >
                            <ContextIcon type={item.type} />
                            <span
                                className='ml-1 text-gray-600 dark:text-foreground whitespace-nowrap overflow-hidden text-ellipsis text-xs'
                                title={label}
                            >
                                {label}
                            </span>
                        </div>
                    );
                })}
            </div>
        );
    }

    // 兜底：显示纯文本
    return (
        <div className='flex flex-row items-center h-6 min-w-20 w-full px-2 text-sm bg-[#f0f1f5] dark:bg-secondary border-b dark:border-border justify-start rounded-tl-sm '>
            <Folder height={16} width={16} className='mr-1 text-gray-500 dark:text-muted-foreground' />
            <span className='text-gray-500 dark:text-muted-foreground truncate w-full' title={content}>
                {content}
            </span>
        </div >
    );
}
