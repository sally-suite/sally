import React, { useCallback, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { Code2, Copy, GripVertical, ImagePlus, Link2, List, ListOrdered, ListTodo, Quote, Table as TableIcon, Trash2, Type } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
    DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { TableGridPicker } from './table-grid-picker';

const LIST_CONTAINER_TYPES = new Set(['bulletList', 'orderedList', 'taskList']);

interface BlockInfo {
    from: number;
    to: number;
    commandPos: number;
    isTextblock: boolean;
    typeName: string;
    level?: number;
    top: number;
}

interface BlockHandleProps {
    editor: Editor;
    children: React.ReactNode;
    onInsertImage?: (insertPos: number) => void;
    onInsertLink?: (insertPos: number) => void;
}

const HANDLE_WIDTH = 18;
const HANDLE_GUTTER = 28;
const HANDLE_LEFT = 4;

const segmentClass = 'flex-1 justify-center py-1.5 rounded-none first:rounded-l-md last:rounded-r-md';
const segmentActiveClass = 'bg-gray-100 text-gray-900 dark:bg-muted dark:text-white';
const segmentIdleClass = 'text-gray-600 dark:text-foreground data-[highlighted]:bg-gray-100 dark:data-[highlighted]:bg-muted';

/** Notion-style block handle + menu. */
export function BlockHandle({ editor, children, onInsertImage, onInsertLink }: BlockHandleProps) {
    const [block, setBlock] = useState<BlockInfo | null>(null);
    const openRef = React.useRef(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const [tableSubOpen, setTableSubOpen] = useState(false);

    const locate = useCallback((e: React.MouseEvent) => {
        if (openRef.current) return;
        const view = editor.view;
        const target = e.target as HTMLElement;
        if (!target || !view.dom.contains(target)) return;
        const coords = view.posAtCoords({ left: e.clientX, top: e.clientY });
        if (!coords) return;

        const doc = view.state.doc;
        const $pos = doc.resolve(coords.pos);
        let node = null;
        let from = -1;
        if ($pos.depth >= 1) {
            from = $pos.before(1);
            node = doc.nodeAt(from);
        } else {
            node = $pos.nodeBefore;
            if (node) {
                from = coords.pos - node.nodeSize;
            } else {
                node = $pos.nodeAfter;
                if (node) from = coords.pos;
            }
        }
        if (!node || from < 0) {
            setBlock(null);
            return;
        }
        const blockEl = view.nodeDOM(from);
        if (!(blockEl instanceof HTMLElement)) {
            setBlock(null);
            return;
        }
        const pmRect = (view.dom as HTMLElement).getBoundingClientRect();
        const rect = blockEl.getBoundingClientRect();
        const typeName = node.type.name;
        const inListContainer = LIST_CONTAINER_TYPES.has(typeName);
        setBlock({
            from,
            to: from + node.nodeSize,
            commandPos: coords.pos,
            isTextblock: node.isTextblock || inListContainer,
            typeName,
            level: node.type.name === 'heading' ? node.attrs.level : undefined,
            top: rect.top - pmRect.top + rect.height / 2 - HANDLE_WIDTH / 2,
        });
    }, [editor]);

    const turnInto = (command: (chain: ReturnType<Editor['chain']>) => void) => {
        if (!block) return;
        const chain = editor.chain().focus().setTextSelection(block.commandPos);
        command(chain);
        chain.run();
    };

    return (
        <div
            className="relative sally-block-handle-host"
            style={{ paddingLeft: HANDLE_GUTTER }}
            onMouseOver={locate}
        >
            {children}
            {block && (
                <DropdownMenu open={menuOpen} onOpenChange={(open) => { openRef.current = open; setMenuOpen(open); if (!open) setTableSubOpen(false); }}>
                    <DropdownMenuTrigger asChild>
                        <button
                            type="button"
                            data-block-handle
                            title="Block menu"
                            aria-label="Block menu"
                            onMouseDown={(e) => e.preventDefault()}
                            className="absolute z-10 inline-flex items-center justify-center rounded text-gray-300 hover:bg-gray-100 hover:text-gray-600 dark:text-muted-foreground dark:hover:bg-accent/70 dark:hover:text-foreground"
                            style={{
                                top: block.top,
                                left: HANDLE_LEFT,
                                width: HANDLE_WIDTH,
                                height: HANDLE_WIDTH,
                            }}
                        >
                            <GripVertical size={14} />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-[184px]">
                        <div className="flex items-stretch -mx-1 px-1 py-0.5">
                            <DropdownMenuItem
                                className={cn(segmentClass, block.typeName === 'paragraph' ? segmentActiveClass : segmentIdleClass)}
                                title="Body"
                                disabled={!block.isTextblock}
                                onClick={() => turnInto((chain) => chain.setParagraph())}
                            >
                                <Type size={13} strokeWidth={2.2} />
                            </DropdownMenuItem>
                            {([1, 2, 3] as const).map((level) => (
                                <DropdownMenuItem
                                    key={level}
                                    className={cn(
                                        segmentClass,
                                        'text-[12px] font-semibold',
                                        block.typeName === 'heading' && block.level === level
                                            ? segmentActiveClass
                                            : segmentIdleClass,
                                    )}
                                    title={`Heading ${level}`}
                                    disabled={!block.isTextblock}
                                    onClick={() => turnInto((chain) => chain.setHeading({ level }))}
                                >
                                    H{level}
                                </DropdownMenuItem>
                            ))}
                        </div>
                        <DropdownMenuSeparator />
                        <div className="flex items-stretch -mx-1 px-1 py-0.5">
                            {([
                                { title: 'Bullet list', icon: List, type: 'bulletList', disabled: !block.isTextblock, command: (c) => c.toggleBulletList() },
                                { title: 'Numbered list', icon: ListOrdered, type: 'orderedList', disabled: !block.isTextblock, command: (c) => c.toggleOrderedList() },
                                { title: 'Task list', icon: ListTodo, type: 'taskList', disabled: !block.isTextblock, command: (c) => c.toggleTaskList() },
                                { title: 'Quote', icon: Quote, type: 'blockquote', disabled: false, command: (c) => c.toggleBlockquote() },
                                { title: 'Code block', icon: Code2, type: 'codeBlock', disabled: !block.isTextblock, command: (c) => c.toggleCodeBlock() },
                            ] as const).map(({ title, icon: Icon, type, disabled, command }) => (
                                <DropdownMenuItem
                                    key={type}
                                    className={cn(segmentClass, block.typeName === type ? segmentActiveClass : segmentIdleClass)}
                                    title={title}
                                    disabled={disabled}
                                    onClick={() => turnInto(command)}
                                >
                                    <Icon size={13} />
                                </DropdownMenuItem>
                            ))}
                        </div>
                        <DropdownMenuSeparator />
                        <div className="flex items-stretch -mx-1 px-1 py-0.5">
                            <DropdownMenuItem
                                className={cn(segmentClass, segmentIdleClass)}
                                title="Insert link"
                                onClick={() => onInsertLink?.(block.to)}
                            >
                                <Link2 size={13} />
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                className={cn(segmentClass, segmentIdleClass)}
                                title="Insert image"
                                onClick={() => onInsertImage?.(block.to)}
                            >
                                <ImagePlus size={13} />
                            </DropdownMenuItem>
                            <DropdownMenuSub open={tableSubOpen} onOpenChange={setTableSubOpen}>
                                <DropdownMenuSubTrigger
                                    className={cn(segmentClass, segmentIdleClass, '[&>svg:last-child]:hidden')}
                                    title="Insert table"
                                >
                                    <TableIcon size={13} />
                                </DropdownMenuSubTrigger>
                                <DropdownMenuSubContent className="p-0 min-w-0 w-auto" sideOffset={4}>
                                    <TableGridPicker
                                        onPick={(rows, cols) => {
                                            setTableSubOpen(false);
                                            setMenuOpen(false);
                                            openRef.current = false;
                                            editor.chain()
                                                .setTextSelection(block.to)
                                                .insertTable({ rows, cols, withHeaderRow: true })
                                                .run();
                                        }}
                                    />
                                </DropdownMenuSubContent>
                            </DropdownMenuSub>
                        </div>
                        <DropdownMenuSeparator />
                        <div className="flex items-stretch -mx-1 px-1 py-0.5">
                            <DropdownMenuItem
                                className={cn(segmentClass, segmentIdleClass)}
                                title="Duplicate"
                                onClick={() => {
                                    const node = block ? editor.state.doc.nodeAt(block.from) : null;
                                    if (!node) return;
                                    editor.chain().insertContentAt(block!.to, node.toJSON()).run();
                                }}
                            >
                                <Copy size={13} />
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                className={cn(segmentClass, segmentIdleClass)}
                                title="Delete"
                                onClick={() => {
                                    if (!block) return;
                                    editor.chain().deleteRange({ from: block.from, to: block.to }).run();
                                    openRef.current = false;
                                    setMenuOpen(false);
                                    setBlock(null);
                                }}
                            >
                                <Trash2 size={13} className="text-red-400" />
                            </DropdownMenuItem>
                        </div>
                    </DropdownMenuContent>
                </DropdownMenu>
            )}
        </div>
    );
}
