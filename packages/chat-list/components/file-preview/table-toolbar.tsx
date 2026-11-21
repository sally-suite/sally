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
const btnClass = 'inline-flex items-center justify-center gap-0.5 w-6 h-6 shrink-0 rounded text-gray-500 hover:bg-gray-200/70 hover:text-gray-700 dark:text-slate-400 dark:hover:bg-slate-700/70 dark:hover:text-slate-200';
const btnActiveClass = 'bg-gray-200 text-gray-900 dark:bg-slate-600 dark:text-white';

/** 表格工具条：行列增删、表头切换、合并/拆分单元格、删除表格，
 *  均基于 @tiptap/extension-table 内置命令。
 *  menuOpenRef：可选的外部共享 ref，由 Floating 包装组件传入，用于感知下拉菜单开合状态。 */
export function TableToolbar({ editor, menuOpenRef }: { editor: Editor; menuOpenRef?: React.MutableRefObject<number> }) {
    const openMenusRef = menuOpenRef ?? React.useRef(0);
    const onMenuOpenChange = (open: boolean) => {
        openMenusRef.current += open ? 1 : -1;
    };
    return (
        <div className="flex items-center gap-0.5 rounded-md border border-gray-200 bg-white p-1 shadow-md dark:border-slate-700 dark:bg-slate-800">
            {/* 行操作 */}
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
            {/* 列操作 */}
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
            {/* 切换表头行 */}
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
            {/* 合并 / 拆分单元格 */}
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
            <span className="w-px h-4 mx-0.5 shrink-0 bg-gray-200 dark:bg-slate-700" />
            {/* 删除表格 */}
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

/** 浮动表格工具条：光标位于表格内时出现在光标上方（需置于编辑器的 relative 包裹层内）。
 *  不依赖 tippy/BubbleMenu，直接基于选区坐标定位，随事务（输入、移动光标）实时更新。 */
export function TableToolbarFloating({ editor }: { editor: Editor }) {
    const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
    const toolbarRef = useRef<HTMLDivElement>(null);
    // 当前打开的下拉菜单数：打开期间冻结工具条（菜单打开会把焦点移进菜单，触发编辑器 blur，
    // 若此时隐藏工具条，菜单会随工具条一起被卸载）
    const openMenusRef = useRef(0);
    // 工具条是否已显示：首次出现需要非空选区（拖选单元格），出现后只要仍在表格内且
    // 编辑器聚焦就保持，避免鼠标划过时的瞬时状态抖动导致闪烁隐藏
    const shownRef = useRef(false);

    useEffect(() => {
        const update = () => {
            // 菜单打开期间冻结定位
            if (openMenusRef.current > 0) return;
            // 仅在表格内且存在非空选区（拖选多个单元格）时显示，用于合并/拆分；
            // 普通光标编辑由 table-handles 的行列把手接管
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
            // 保持工具条在编辑区可视范围内
            left = Math.max(0, Math.min(left, pmRect.width - width));
            const top = Math.max(0, coords.top - pmRect.top - height - 6);
            setPos({ top, left });
        };
        update();
        editor.on('transaction', update);
        editor.on('focus', update);
        // 失焦时隐藏；工具条按钮都 preventDefault 了 mousedown，不会触发 blur；
        // 下拉菜单打开期间的 blur（焦点移入菜单）被忽略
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
