import React, { useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { GripHorizontal, GripVertical } from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '../ui/dropdown-menu';

interface HandleTarget {
    /** 单元格起始位置，命令执行前把选区移入该单元格 */
    cellPos: number;
    /** 把手相对编辑区顶部的位置 */
    top: number;
    left: number;
}

interface TableHandlesProps {
    editor: Editor;
    children: React.ReactNode;
}

const HANDLE_SIZE = 16;
const itemClass = 'text-[13px] gap-2 py-1';
const handleBtnClass = 'absolute z-10 inline-flex items-center justify-center rounded border border-gray-200 bg-white shadow-sm text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:border-border dark:bg-secondary dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground';

/** Notion 式表格行列把手：hover 到某个单元格时，
 *  该列顶部出现列把手（上/下加列、删列、切换表头列），
 *  该行右侧出现行把手（上/下加行、切换表头行、删行）。
 *  通过包裹编辑器内容实现把手与内容同滚动。 */
export function TableHandles({ editor, children }: TableHandlesProps) {
    const [row, setRow] = useState<HandleTarget | null>(null);
    const [col, setCol] = useState<HandleTarget | null>(null);
    // 菜单打开期间冻结把手定位
    const openRef = useRef(false);

    const locate = (e: React.MouseEvent) => {
        if (openRef.current) return;
        const view = editor.view;
        const target = e.target as HTMLElement;
        // 把手自身与 Portal 菜单（React 事件沿组件树冒泡）都忽略
        if (!target || !view.dom.contains(target)) return;
        const coords = view.posAtCoords({ left: e.clientX, top: e.clientY });
        if (!coords) return;

        const doc = view.state.doc;
        const $pos = doc.resolve(coords.pos);
        // 自内向外找到 table / tableRow / tableCell(或 tableHeader) 祖先
        let tableDepth = -1;
        let rowDepth = -1;
        let cellDepth = -1;
        for (let d = $pos.depth; d > 0; d--) {
            const name = $pos.node(d).type.name;
            if (name === 'table' && tableDepth < 0) tableDepth = d;
            else if (name === 'tableRow' && rowDepth < 0) rowDepth = d;
            else if ((name === 'tableCell' || name === 'tableHeader') && cellDepth < 0) cellDepth = d;
        }
        if (tableDepth < 0 || rowDepth < 0 || cellDepth < 0) {
            // 不在表格内：若鼠标处于把手热区（行把手右侧带、列把手上侧带），保持现状不清除，
            // 否则鼠标从单元格移向把手时，越过表格边缘的几像素就会把把手清掉
            const pmRect = (view.dom as HTMLElement).getBoundingClientRect();
            const x = e.clientX - pmRect.left;
            const y = e.clientY - pmRect.top;
            const nearRow = row && y > row.top - 12 && y < row.top + HANDLE_SIZE + 12
                && x > row.left - 8 && x < row.left + HANDLE_SIZE + 32;
            const nearCol = col && x > col.left - 12 && x < col.left + HANDLE_SIZE + 12
                && y > col.top - 8 && y < col.top + HANDLE_SIZE + 32;
            if (!nearRow && !nearCol) {
                setRow(null);
                setCol(null);
            }
            return;
        }
        const tablePos = $pos.before(tableDepth);
        const rowPos = $pos.before(rowDepth);
        const cellPos = $pos.before(cellDepth);
        const tableEl = view.nodeDOM(tablePos);
        const rowEl = view.nodeDOM(rowPos);
        const cellEl = view.nodeDOM(cellPos);
        if (!(tableEl instanceof HTMLElement) || !(rowEl instanceof HTMLElement) || !(cellEl instanceof HTMLElement)) {
            setRow(null);
            setCol(null);
            return;
        }
        const pmRect = (view.dom as HTMLElement).getBoundingClientRect();
        const tableRect = tableEl.getBoundingClientRect();
        const rowRect = rowEl.getBoundingClientRect();
        const cellRect = cellEl.getBoundingClientRect();
        setCol({
            cellPos,
            top: tableRect.top - pmRect.top - HANDLE_SIZE - 4,
            left: cellRect.left + cellRect.width / 2 - pmRect.left - HANDLE_SIZE / 2,
        });
        setRow({
            cellPos,
            top: rowRect.top + rowRect.height / 2 - pmRect.top - HANDLE_SIZE / 2,
            left: tableRect.right - pmRect.left + 4,
        });
    };

    /** 把选区移入目标单元格后执行表格命令 */
    const cellCmd = (cellPos: number, command: (chain: ReturnType<Editor['chain']>) => void) => {
        const chain = editor.chain().setTextSelection(cellPos + 1);
        command(chain);
        chain.run();
    };

    return (
        <div className="relative" onMouseOver={locate}>
            {children}
            {row && (
                <DropdownMenu onOpenChange={(open) => { openRef.current = open; }}>
                    <DropdownMenuTrigger asChild>
                        <button
                            type="button"
                            className={handleBtnClass}
                            style={{ top: row.top, left: row.left, width: HANDLE_SIZE, height: HANDLE_SIZE }}
                            title="Row menu"
                            aria-label="Row menu"
                            onMouseDown={(e) => e.preventDefault()}
                        >
                            <GripVertical size={12} />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                        <DropdownMenuItem
                            className={itemClass}
                            onClick={() => cellCmd(row.cellPos, (chain) => chain.addRowBefore())}
                        >
                            Insert row above
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            className={itemClass}
                            onClick={() => cellCmd(row.cellPos, (chain) => chain.addRowAfter())}
                        >
                            Insert row below
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            className={itemClass}
                            onClick={() => cellCmd(row.cellPos, (chain) => chain.toggleHeaderRow())}
                        >
                            Toggle header row
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            className={itemClass}
                            onClick={() => {
                                cellCmd(row.cellPos, (chain) => chain.deleteRow());
                                setRow(null);
                            }}
                        >
                            <span className="text-red-400">Delete row</span>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            )}
            {col && (
                <DropdownMenu onOpenChange={(open) => { openRef.current = open; }}>
                    <DropdownMenuTrigger asChild>
                        <button
                            type="button"
                            className={handleBtnClass}
                            style={{ top: col.top, left: col.left, width: HANDLE_SIZE, height: HANDLE_SIZE }}
                            title="Column menu"
                            aria-label="Column menu"
                            onMouseDown={(e) => e.preventDefault()}
                        >
                            <GripHorizontal size={12} />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                        <DropdownMenuItem
                            className={itemClass}
                            onClick={() => cellCmd(col.cellPos, (chain) => chain.addColumnBefore())}
                        >
                            Insert column left
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            className={itemClass}
                            onClick={() => cellCmd(col.cellPos, (chain) => chain.addColumnAfter())}
                        >
                            Insert column right
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            className={itemClass}
                            onClick={() => cellCmd(col.cellPos, (chain) => chain.toggleHeaderColumn())}
                        >
                            Toggle header column
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            className={itemClass}
                            onClick={() => {
                                cellCmd(col.cellPos, (chain) => chain.deleteColumn());
                                setCol(null);
                            }}
                        >
                            <span className="text-red-400">Delete column</span>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            )}
        </div>
    );
}
