import React, { useEffect, useRef } from 'react';
import { ListTree } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import type { MarkdownOutlineItem } from './markdown-outline';

interface MarkdownEditorOutlineProps {
    items: MarkdownOutlineItem[];
    activeId: string | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSelect: (item: MarkdownOutlineItem) => void;
    className?: string;
}

const LEVEL_PAD: Record<1 | 2 | 3, string> = {
    1: 'pl-2',
    2: 'pl-4',
    3: 'pl-6',
};

/** 左侧浮动目录：按钮固定不随正文滚动，展开列表在按钮下方。 */
export function MarkdownEditorOutline({
    items,
    activeId,
    open,
    onOpenChange,
    onSelect,
    className,
}: MarkdownEditorOutlineProps) {
    const rootRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (e: MouseEvent | PointerEvent) => {
            const el = rootRef.current;
            if (!el || el.contains(e.target as Node)) return;
            onOpenChange(false);
        };
        document.addEventListener('pointerdown', onPointerDown, true);
        return () => document.removeEventListener('pointerdown', onPointerDown, true);
    }, [open, onOpenChange]);

    return (
        <div
            ref={rootRef}
            className={cn(
                'absolute left-2 top-3 z-40 flex flex-col items-start pointer-events-none',
                className,
            )}
            aria-label="Document outline"
        >
            <div className="pointer-events-auto flex flex-col items-start max-w-[min(240px,calc(100vw-2rem))]">
                <button
                    type="button"
                    title="目录"
                    aria-label="目录"
                    aria-expanded={open}
                    onClick={() => onOpenChange(!open)}
                    className={cn(
                        'inline-flex items-center justify-center w-9 h-9 rounded-full',
                        'border border-gray-200 bg-white text-gray-600 shadow-md',
                        'hover:bg-gray-100 hover:text-gray-900',
                        'dark:border-border dark:bg-secondary dark:text-foreground',
                        'dark:hover:bg-accent dark:hover:text-white',
                        open && 'ring-2 ring-blue-500/50 border-blue-400 dark:border-blue-500 dark:ring-blue-400/40',
                    )}
                >
                    <ListTree size={17} strokeWidth={2} />
                </button>
                {open && (
                    <div
                        className={cn(
                            'mt-2 w-[220px] max-h-[min(56vh,400px)]',
                            'flex flex-col rounded-lg border shadow-xl overflow-hidden',
                            'border-gray-200 bg-white',
                            'dark:border-border dark:bg-card',
                        )}
                    >
                        <div className="shrink-0 px-3 py-2 border-b border-gray-200 bg-gray-50 dark:border-border dark:bg-secondary">
                            <span className="text-[11px] font-medium text-gray-600 dark:text-foreground">
                                目录
                            </span>
                        </div>
                        <div className="flex-1 min-h-0 overflow-y-auto py-1.5 px-1 bg-white dark:bg-card">
                            {items.length === 0 ? (
                                <p className="px-2 py-2 text-[11px] leading-relaxed text-gray-500 dark:text-muted-foreground">
                                    暂无标题。请使用 H1–H3，或源码里写{' '}
                                    <code className="text-[10px] rounded px-1 py-0.5 bg-gray-100 text-gray-700 dark:bg-secondary dark:text-foreground">
                                        ## 标题
                                    </code>
                                    。
                                </p>
                            ) : (
                                <ul className="flex flex-col gap-0.5">
                                    {items.map((item) => (
                                        <li key={item.id}>
                                            <button
                                                type="button"
                                                title={item.text}
                                                onClick={() => onSelect(item)}
                                                className={cn(
                                                    'w-full text-left rounded-md px-2 py-1 text-[12px] leading-snug truncate',
                                                    'text-gray-700 hover:bg-gray-100 hover:text-gray-900',
                                                    'dark:text-foreground dark:hover:bg-accent dark:hover:text-foreground',
                                                    LEVEL_PAD[item.level],
                                                    activeId === item.id
                                                        && 'bg-blue-100 text-blue-900 font-medium dark:bg-blue-950 dark:text-blue-100',
                                                )}
                                            >
                                                <span className={cn(item.level === 1 && 'font-medium')}>{item.text}</span>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

export default MarkdownEditorOutline;