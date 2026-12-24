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
    cellPos: number;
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

/** Row/column handles on table hover (Notion-style). */
export function TableHandles({ editor, children }: TableHandlesProps) {
    const [row, setRow] = useState<HandleTarget | null>(null);
    const [col, setCol] = useState<HandleTarget | null>(null);
    const openRef = useRef(false);

    const locate = (e: React.MouseEvent) => {
        if (openRef.current) return;
        const view = editor.view;
        const target = e.target as HTMLElement;
        if (!target || !view.dom.contains(target)) return;
        const coords = view.posAtCoords({ left: e.clientX, top: e.clientY });
        if (!coords) return;

        const doc = view.state.doc;
        const $pos = doc.resolve(coords.pos);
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
