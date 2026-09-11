import React from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export interface ColumnDef {
  key: string;
  title: string;
  render?: (row: any) => React.ReactNode;
}

export interface DataTableProps {
  columns: ColumnDef[];
  data: any[];
  loading?: boolean;
  emptyText?: string;
  onRowClick?: (row: any) => void;
  /** 可选：为展开的行渲染详情内容（显示在该行正下方，横跨所有列） */
  renderExpanded?: (row: any) => React.ReactNode;
  /** 可选：判断某行当前是否处于展开状态（配合 renderExpanded 使用） */
  isRowExpanded?: (row: any) => boolean;
}

export default function DataTable({
  columns,
  data,
  loading = false,
  emptyText = '暂无数据',
  onRowClick,
  renderExpanded,
  isRowExpanded,
}: DataTableProps) {
  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((c) => (
              <TableHead key={c.key}>{c.title}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                加载中...
              </TableCell>
            </TableRow>
          ) : data.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                {emptyText}
              </TableCell>
            </TableRow>
          ) : (
            data.map((row, i) => (
              <React.Fragment key={(row as any).id ?? i}>
                <TableRow
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={onRowClick ? 'cursor-pointer' : undefined}
                >
                  {columns.map((c) => (
                    <TableCell key={c.key}>
                      {c.render ? c.render(row) : (row as any)[c.key] ?? '-'}
                    </TableCell>
                  ))}
                </TableRow>
                {renderExpanded && isRowExpanded?.(row) && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={columns.length} className="bg-muted/30 p-3">
                      {renderExpanded(row)}
                    </TableCell>
                  </TableRow>
                )}
              </React.Fragment>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}
