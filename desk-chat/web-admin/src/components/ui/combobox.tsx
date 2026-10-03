import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';

export interface ComboboxOption {
  value: string;
  label?: string;
}

export interface ComboboxProps {
  /** 当前选中值（受控），undefined/'' 表示未选中 */
  value?: string;
  /** 候选列表 */
  options: ComboboxOption[];
  /** 选中或清空时触发；undefined 表示清空 */
  onSelect: (value: string | undefined) => void;
  placeholder?: string;
  /** 搜索无匹配项时的提示文案 */
  emptyText?: string;
  className?: string;
}

/**
 * 自动完成下拉框（Autocomplete / Combobox）。
 * - 输入实时过滤候选列表（忽略大小写）
 * - ↑/↓ 移动高亮项，Enter 选中高亮项（或输入值精确匹配项）
 * - 点选列表项直接选中
 * - 选中后右侧出现清除按钮，点击触发 onSelect(undefined)
 */
export function Combobox({
  value = '',
  options,
  onSelect,
  placeholder,
  emptyText = '无匹配用户',
  className,
}: ComboboxProps) {
  const [input, setInput] = React.useState(value);
  const [open, setOpen] = React.useState(false);
  const [highlighted, setHighlighted] = React.useState(-1);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const listRef = React.useRef<HTMLUListElement>(null);

  // 外部 value 变化时同步输入框（如被父组件清空）
  React.useEffect(() => {
    setInput(value);
  }, [value]);

  const query = input.trim().toLowerCase();
  const filtered = React.useMemo(() => {
    if (!query) return options;
    return options.filter(
      (o) =>
        o.value.toLowerCase().includes(query) ||
        (o.label && o.label.toLowerCase().includes(query))
    );
  }, [options, query]);

  const select = React.useCallback(
    (v: string) => {
      setInput(v);
      setOpen(false);
      setHighlighted(-1);
      onSelect(v);
    },
    [onSelect]
  );

  const clear = React.useCallback(() => {
    setInput('');
    setOpen(false);
    setHighlighted(-1);
    onSelect(undefined);
  }, [onSelect]);

  // 点击组件外部时关闭下拉
  React.useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setInput(value);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open, value]);

  // 高亮项滚动到可视区域
  React.useEffect(() => {
    if (highlighted < 0 || !listRef.current) return;
    const el = listRef.current.children[highlighted] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest' });
  }, [highlighted]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      setHighlighted((h) => Math.min(h + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlighted((h) => Math.max(h - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const exact = options.find((o) => o.value.toLowerCase() === query);
      if (highlighted >= 0 && filtered[highlighted]) {
        select(filtered[highlighted].value);
      } else if (exact) {
        select(exact.value);
      } else if (input.trim()) {
        // 没有匹配项时，允许直接按输入内容过滤
        select(input.trim());
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setInput(value);
    }
  };

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <Input
        role="combobox"
        aria-expanded={open}
        autoComplete="off"
        value={input}
        placeholder={placeholder}
        onChange={(e) => {
          setInput(e.target.value);
          setOpen(true);
          setHighlighted(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        className="h-9 w-[220px] pr-8"
      />
      {input && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="清除筛选"
          onClick={clear}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      )}
      {open && (
        <ul
          ref={listRef}
          role="listbox"
          className="absolute z-50 mt-1 max-h-64 w-[260px] overflow-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        >
          {filtered.length === 0 ? (
            <li className="px-2 py-3 text-center text-sm text-muted-foreground">{emptyText}</li>
          ) : (
            filtered.map((o, i) => (
              <li
                key={o.value}
                role="option"
                aria-selected={o.value === value}
                onMouseDown={(e) => {
                  // 用 mousedown 抢在 blur 之前选中
                  e.preventDefault();
                  select(o.value);
                }}
                onMouseEnter={() => setHighlighted(i)}
                className={cn(
                  'cursor-pointer truncate rounded-sm px-2 py-1.5 text-sm',
                  i === highlighted && 'bg-accent text-accent-foreground'
                )}
              >
                {o.label ?? o.value}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

export default Combobox;