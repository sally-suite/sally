import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';

// 文档类型（对应 agents / skills 表的 type 字段）
export const DOC_TYPES = [
  { value: 'doc', label: '文档（doc）' },
  { value: 'sheet', label: '表格（sheet）' },
  { value: 'slide', label: '演示（slide）' },
  { value: 'email', label: '邮件（email）' },
  { value: 'note', label: '笔记（note）' },
  { value: 'side', label: '侧边栏（side）' },
];

interface DocTypeSelectProps {
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

/**
 * 文档类型下拉选择组件（通用，Agents / Skills 等表单共用）。
 * value 为空时显示 placeholder，不自动选中默认项。
 */
export function DocTypeSelect({
  value,
  onChange,
  placeholder = '选择文档类型',
  className,
}: DocTypeSelectProps) {
  // 注意：value 必须保持受控（空值时传 '' 而不是 undefined）。
  // 若传 undefined，Radix Select 会退化为非受控模式并保留内部上一次的选中值，
  // 导致表单 reset 清空 type 后界面上仍显示旧值。
  return (
    <Select value={value || ''} onValueChange={onChange}>
      <SelectTrigger className={className}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {DOC_TYPES.map((t) => (
          <SelectItem key={t.value} value={t.value}>
            {t.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}