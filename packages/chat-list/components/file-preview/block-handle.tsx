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
    /** 顶层块节点的起止位置（ProseMirror 文档坐标） */
    from: number;
    to: number;
    /** 执行块转换命令时使用的选区位置（列表内需落在 listItem 内） */
    commandPos: number;
    /** 是否为文本块（只有文本块才能转换类型） */
    isTextblock: boolean;
    /** 顶层块的节点类型名，用于菜单选中态 */
    typeName: string;
    /** heading 时的级别 */
    level?: number;
    /** 把手相对编辑区顶部的偏移 */
    top: number;
}

interface BlockHandleProps {
    editor: Editor;
    children: React.ReactNode;
    /** 打开项目图片选择弹窗；insertPos 为当前块之后的文档坐标，插入的图片会落在此处 */
    onInsertImage?: (insertPos: number) => void;
    /** 打开链接弹窗；insertPos 为当前块之后的文档坐标，新链接会落在此处 */
    onInsertLink?: (insertPos: number) => void;
}

const HANDLE_WIDTH = 18;
/** 正文左侧预留沟槽，把手放在沟槽内，不压住段落文字 */
const HANDLE_GUTTER = 28;
const HANDLE_LEFT = 4;

/** 段选按钮（T / H1-H3 / 图标操作）通用样式 */
const segmentClass = 'flex-1 justify-center py-1.5 rounded-none first:rounded-l-md last:rounded-r-md';
const segmentActiveClass = 'bg-gray-100 text-gray-900 dark:bg-muted dark:text-white';
const segmentIdleClass = 'text-gray-600 dark:text-foreground data-[highlighted]:bg-gray-100 dark:data-[highlighted]:bg-muted';

/** Notion 式块级把手：hover 到编辑器任意块级内容时，左侧出现 ⠿ 把手，
 *  点击弹出图标式工具条菜单（正文/标题、列表类型、块操作）。
 *  通过包裹编辑器内容实现把手与内容同滚动。 */
export function BlockHandle({ editor, children, onInsertImage, onInsertLink }: BlockHandleProps) {
    const [block, setBlock] = useState<BlockInfo | null>(null);
    // 菜单打开期间用 ref 冻结定位，避免把手跳动导致菜单错位
    const openRef = React.useRef(false);
    // 受控开关：表格子菜单选中后需要连同整个菜单一起关闭
    const [menuOpen, setMenuOpen] = useState(false);
    const [tableSubOpen, setTableSubOpen] = useState(false);

    const locate = useCallback((e: React.MouseEvent) => {
        // 菜单打开时不重新定位：移向菜单途中经过编辑器内容会触发 mouseover，
        // 若此时换块或解析失败，把手会移动/消失，菜单锚点随之错位
        if (openRef.current) return;
        const view = editor.view;
        const target = e.target as HTMLElement;
        // 只响应编辑器 DOM 内的事件：
        // 把手自身、以及 Portal 到 body 的下拉菜单（React 事件会沿组件树冒泡回这里）都直接忽略
        if (!target || !view.dom.contains(target)) return;
        const coords = view.posAtCoords({ left: e.clientX, top: e.clientY });
        if (!coords) return;

        const doc = view.state.doc;
        const $pos = doc.resolve(coords.pos);
        let node = null;
        let from = -1;
        if ($pos.depth >= 1) {
            // 嵌套内容（如列表项、表格单元格）向上取到顶层块
            from = $pos.before(1);
            node = doc.nodeAt(from);
        } else {
            // 位于块之间的空隙：取前一个块（没有则取后一个）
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
                            // 不抢编辑器焦点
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
                        {/* 第一行：正文 T + 标题 H1-H3 */}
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
                        {/* 第二行：列表 / 引用 / 代码块（仅图标） */}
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
                        {/* 第三行：插入链接 / 插入图片 / 插入表格（插入到当前块之后） */}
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
                            {/* 表格子菜单：弹出尺寸网格，滑过格子划选行列数后插入到当前块之后 */}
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
                                            // 受控关闭不会触发 onOpenChange，需手动恢复 hover 定位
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
                        {/* 第四行：块操作（仅图标） */}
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
                                    // 删除会卸载菜单，不会再触发 onOpenChange(false)，需手动恢复 hover 定位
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
