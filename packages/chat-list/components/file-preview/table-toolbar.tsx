import React, { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { ChevronDown, Columns, Merge, PanelTop, Rows, Trash2 } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '../ui/dropdown-menu';

const itemClass = 'text-[13px] gap-2 py-1';
const btnClass = 'inline-flex items-center justify-center gap-0.5 w-6 h-6 shrink-0 rounded text-gray-500 hover:bg-gray-200/70 hover:text-gray-700 dark:text-muted-foreground dark:hover:bg-accent/70 dark:hover:text-foreground';
const btnActiveClass = 'bg-gray-200 text-gray-900 dark:bg-muted dark:text-white';
/** TipTap table toolbar (rows/cols, header, merge, delete). */
export function TableToolbar({ editor, menuOpenRef }: { editor: Editor; menuOpenRef?: React.MutableRefObject<number> }) {
    const openMenusRef = menuOpenRef ?? React.useRef(0);
    const onMenuOpenChange = (open: boolean) => {
        openMenusRef.current += open ? 1 : -1;
    };
    return (
        <div className="flex items-center gap-0.5 rounded-md border border-gray-200 bg-white p-1 shadow-md dark:border-border dark:bg-secondary">
            <DropdownMenu onOpenChange={onMenuOpenChange}>
                <DropdownMenuTrigger asChild>
                    <button
                        type="button"
                        className={btnClass}
                        title="Row"
                        aria-label="Row operations"
                        onMouseDown={(e) => e.preventDefault()}
                    >
                        <Rows size={14} />
                        <ChevronDown size={10} />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                    <DropdownMenuItem
                        className={itemClass}
                        onClick={() => editor.chain().focus().addRowBefore().run()}
                    >
                        Insert row above
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        className={itemClass}
                        onClick={() => editor.chain().focus().addRowAfter().run()}
                    >
                        Insert row below
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        className={itemClass}
                        onClick={() => editor.chain().focus().deleteRow().run()}
                    >
                        Delete row
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu onOpenChange={onMenuOpenChange}>
                <DropdownMenuTrigger asChild>
                    <button
                        type="button"
                        className={btnClass}
                        title="Column"
                        aria-label="Column operations"
                        onMouseDown={(e) => e.preventDefault()}
                    >
                        <Columns size={14} />
                        <ChevronDown size={10} />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                    <DropdownMenuItem
                        className={itemClass}
                        onClick={() => editor.chain().focus().addColumnBefore().run()}
                    >
                        Insert column left
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        className={itemClass}
                        onClick={() => editor.chain().focus().addColumnAfter().run()}
                    >
                        Insert column right
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        className={itemClass}
                        onClick={() => editor.chain().focus().deleteColumn().run()}
                    >
                        Delete column
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            <button
                type="button"
                className={cn(btnClass, editor.isActive('tableHeader') && btnActiveClass)}
                title="Toggle header row"
                aria-label="Toggle header row"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().toggleHeaderRow().run()}
            >
                <PanelTop size={14} />
            </button>
            <button
                type="button"
                className={btnClass}
                title="Merge / split cells"
                aria-label="Merge or split cells"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().mergeOrSplit().run()}
            >
                <Merge size={14} />
            </button>
            <span className="w-px h-4 mx-0.5 shrink-0 bg-gray-200 dark:bg-muted" />
            <button
                type="button"
                className={cn(btnClass, 'hover:text-red-500')}
                title="Delete table"
                aria-label="Delete table"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => editor.chain().focus().deleteTable().run()}
            >
                <Trash2 size={14} />
            </button>
        </div>
    );
}

/** Floating table toolbar above selection. */
export function TableToolbarFloating({ editor }: { editor: Editor }) {
    const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
    const toolbarRef = useRef<HTMLDivElement>(null);
    const openMenusRef = useRef(0);
    const shownRef = useRef(false);

    useEffect(() => {
        const update = () => {
            if (openMenusRef.current > 0) return;
            const shouldShow = editor.isActive('table')
                && editor.isFocused
                && (shownRef.current || !editor.state.selection.empty);
            if (!shouldShow) {
                shownRef.current = false;
                setPos(null);
                return;
            }
            shownRef.current = true;
            const { view, state } = editor;
            const { from } = state.selection;
            const coords = view.coordsAtPos(from);
            const pmRect = (view.dom as HTMLElement).getBoundingClientRect();
            const width = toolbarRef.current?.offsetWidth ?? 216;
            const height = toolbarRef.current?.offsetHeight ?? 32;
            let left = coords.left - pmRect.left - width / 2;
            left = Math.max(0, Math.min(left, pmRect.width - width));
            const top = Math.max(0, coords.top - pmRect.top - height - 6);
            setPos({ top, left });
        };
        update();
        editor.on('transaction', update);
        editor.on('focus', update);
        const onBlur = () => {
            if (openMenusRef.current > 0) return;
            shownRef.current = false;
            setPos(null);
        };
        editor.on('blur', onBlur);
        return () => {
            editor.off('transaction', update);
            editor.off('focus', update);
            editor.off('blur', onBlur);
        };
    }, [editor]);

    if (!pos) return null;
    return (
        <div ref={toolbarRef} className="absolute z-20" style={{ top: pos.top, left: pos.left }}>
            <TableToolbar editor={editor} menuOpenRef={openMenusRef} />
        </div>
    );
}
