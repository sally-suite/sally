import React, { useState } from 'react';
import { cn } from 'chat-list/lib/utils';

/** Table size grid for toolbar and block handle menu. */
const TABLE_GRID_MAX = 10;

export function TableGridPicker({ onPick }: { onPick: (rows: number, cols: number) => void }) {
    const [hover, setHover] = useState({ rows: 0, cols: 0 });
    return (
        <div className="flex flex-col gap-1.5 p-2 w-fit">
            <div
                className="grid gap-[2px]"
                style={{ gridTemplateColumns: `repeat(${TABLE_GRID_MAX}, 14px)` }}
                onMouseLeave={() => setHover({ rows: 0, cols: 0 })}
            >
                {Array.from({ length: TABLE_GRID_MAX * TABLE_GRID_MAX }, (_, i) => {
                    const r = Math.floor(i / TABLE_GRID_MAX) + 1;
                    const c = (i % TABLE_GRID_MAX) + 1;
                    const active = r <= hover.rows && c <= hover.cols;
                    return (
                        <button
                            key={i}
                            type="button"
                            tabIndex={-1}
                            aria-label={`${r} rows, ${c} cols`}
                            onMouseEnter={() => setHover({ rows: r, cols: c })}
                            onClick={() => { if (hover.rows > 0) onPick(hover.rows, hover.cols); }}
                            className={cn(
                                'w-[14px] h-[14px] rounded-[2px] border transition-colors',
                                active
                                    ? 'bg-blue-500 border-blue-500'
                                    : 'bg-gray-100 border-gray-300 hover:border-gray-400',
                                'dark:bg-secondary dark:border-border dark:hover:border-border',
                            )}
                        />
                    );
                })}
            </div>
            <div className="text-center text-[11px] text-gray-500 dark:text-muted-foreground select-none">
                {hover.rows > 0 ? `${hover.rows} × ${hover.cols}` : '滑动选择表格尺寸'}
            </div>
        </div>
    );
}
