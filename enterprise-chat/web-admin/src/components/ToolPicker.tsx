import { useEffect, useState, useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { X } from 'lucide-react';
import { fetchToolsCatalog } from '@/api/admin';
import type { ToolRow } from '@/types';

const DOC_TYPE_LABELS: Record<string, string> = {
  doc: '文档',
  sheet: '表格',
  slide: '演示',
  email: '邮件',
  note: '笔记',
  side: '侧边栏',
  common: '通用',
};

/**
 * 工具勾选器：根据文档类型从工具目录（tool_configs，含启停状态）
 * 加载可用工具列表，管理员勾选后以工具名数组返回。
 * - 仅「已启用」的工具可勾选，已停用的置灰展示；
 * - 值里存在但目录中没有的工具（历史数据）显示在“自定义工具”区，可移除。
 */
export function ToolPicker({
  type,
  value,
  onChange,
}: {
  /** 文档类型，用于过滤工具目录 */
  type: string;
  value: string[];
  onChange: (tools: string[]) => void;
}) {
  const [rows, setRows] = useState<ToolRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    fetchToolsCatalog(type)
      .then((res) => {
        if (alive) setRows(res.list || []);
      })
      .catch((e: any) => {
        if (alive) setError(e.message || '工具列表加载失败');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [type]);

  const { own, common, disabledNames } = useMemo(() => {
    const own: ToolRow[] = [];
    const common: ToolRow[] = [];
    const known = new Set<string>();
    for (const r of rows) {
      known.add(r.name);
      if (r.type === 'common') common.push(r);
      else own.push(r);
    }
    const disabledNames = value.filter((n) => !known.has(n));
    return { own, common, disabledNames };
  }, [rows, value]);

  const toggle = (name: string) => {
    onChange(value.includes(name) ? value.filter((n) => n !== name) : [...value, name]);
  };

  const renderList = (list: ToolRow[]) => (
    <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((t) => (
        <div key={t.id} className="flex items-start gap-2">
          <input
            id={`tool-${t.id}`}
            type="checkbox"
            checked={value.includes(t.name)}
            onChange={() => toggle(t.name)}
            disabled={!t.enabled}
            className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed"
          />

          <div className="min-w-0">
            <Label
              htmlFor={`tool-${t.id}`}
              className={`text-sm leading-tight ${t.enabled ? 'cursor-pointer font-normal' : 'cursor-not-allowed font-normal text-muted-foreground/60 line-through'}`}
            >
              {t.displayName || t.name}
              <span className="ml-1 text-xs text-muted-foreground">({t.name})</span>
            </Label>
            {t.description && (
              <p className={`truncate text-xs text-muted-foreground ${t.enabled ? '' : 'opacity-60'}`}>
                {t.description}
                {!t.enabled && '（已停用）'}
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  );

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> 加载工具列表...
      </div>
    );
  }

  if (error) {
    return <p className="text-sm text-destructive">{error}</p>;
  }

  if (rows.length === 0 && value.length === 0) {
    return <p className="text-sm text-muted-foreground">该文档类型暂无可用工具。</p>;
  }

  return (
    <div className="space-y-4">
      {own.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">
            {DOC_TYPE_LABELS[type] || type}工具
          </p>
          {renderList(own)}
        </div>
      )}
      {common.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">通用工具</p>
          {renderList(common)}
        </div>
      )}
      {disabledNames.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">
            已配置的其他工具（不在当前目录中，移除后不再保存）
          </p>
          <div className="flex flex-wrap gap-1.5">
            {disabledNames.map((n) => (
              <Badge key={n} variant="secondary" className="gap-1">
                {n}
                <button
                  type="button"
                  aria-label={`移除 ${n}`}
                  onClick={() => onChange(value.filter((v) => v !== n))}
                  className="rounded-full hover:bg-accent"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
