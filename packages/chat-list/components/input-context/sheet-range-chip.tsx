import React from 'react';
import { X, Table2 } from 'lucide-react';
import { DataContextItem } from 'chat-list/types/plugin';

interface ISheetRangeChipProps {
    item: DataContextItem;
    onRemove: () => void;
}

/**
 * 解析 "Sheet1!$B$3:$F$8" / "B3:F8" 类型的地址，拆出 sheet 名和范围
 */
const parseAddress = (address: string): { sheetName: string; range: string } => {
    const addr = address || '';
    const idx = addr.lastIndexOf('!');
    if (idx > -1) {
        return { sheetName: addr.slice(0, idx), range: addr.slice(idx + 1) };
    }
    return { sheetName: '', range: addr };
};

/**
 * 表格选区上下文 chip：表格图标 + sheet 名 + 选区范围 + 关闭
 */
export default function SheetRangeChip({ item, onRemove }: ISheetRangeChipProps) {
    const data = (typeof item.data === 'object' && item.data !== null ? item.data : {}) as {
        address?: string;
        sheetName?: string;
        activeRange?: string;
    };
    const parsed = parseAddress(data.address || data.activeRange || '');
    // 优先使用 data.sheetName，其次从地址里解析
    const sheetName = data.sheetName || parsed.sheetName || '';
    const range = parsed.range;

    return (
        <div
            className='flex flex-row items-center h-6 pl-1.5 pr-1 rounded-sm border border-primary/30 bg-primary/5 dark:bg-primary/10 flex-shrink-0'
            title={sheetName ? `${sheetName}!${range}` : range}
        >
            <Table2 height={14} width={14} className='text-primary flex-shrink-0' />
            <div className='ml-1 flex flex-row items-center whitespace-nowrap text-xs'>
                {
                    sheetName && (
                        <span className='text-gray-500 dark:text-muted-foreground max-w-[80px] overflow-hidden text-ellipsis'>
                            {sheetName}
                        </span>
                    )
                }
                {
                    sheetName && range && (
                        <span className='mx-1 text-gray-300 dark:text-muted-foreground'>·</span>
                    )
                }
                {
                    range && (
                        <span className='text-primary font-medium'>{range}</span>
                    )
                }
            </div>
            <span className='cursor-pointer ml-1.5 flex-shrink-0' onClick={onRemove}>
                <X height={14} width={14} className='text-gray-400 dark:text-muted-foreground hover:text-gray-600 dark:hover:text-foreground' />
            </span>
        </div>
    );
}
