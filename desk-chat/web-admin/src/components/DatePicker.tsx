import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { format, parse } from 'date-fns';
import { zhCN, enUS } from 'date-fns/locale';
import { Calendar as CalendarIcon } from 'lucide-react';
import type { Locale } from 'date-fns';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

const DATE_FORMAT = 'yyyy-MM-dd';

const LOCALES: Record<string, Locale> = {
  'zh-CN': zhCN,
  'en-US': enUS,
};

interface DatePickerProps {
  /** 当前值，格式 yyyy-MM-dd；空字符串表示未选择 */
  value: string;
  onChange: (value: string) => void;
  /** 未选择时按钮显示的文案（已翻译） */
  placeholder: string;
  className?: string;
  disabled?: boolean;
}

/**
 * 基于 shadcn（Popover + Calendar）的日期选择器。
 * 受控组件：value/onChange 使用 yyyy-MM-dd 字符串，便于与后端/表单状态对接；
 * 日历文案与日期格式随 i18n 当前语言切换。
 */
export default function DatePicker({ value, onChange, placeholder, className, disabled }: DatePickerProps) {
  const { i18n, t } = useTranslation('common');
  const [open, setOpen] = useState(false);
  const locale = LOCALES[i18n.language] || zhCN;
  const selected = value ? parse(value, DATE_FORMAT, new Date()) : undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          aria-label={placeholder}
          title={placeholder}
          className={cn(
            'w-36 justify-start px-3 text-left font-normal',
            !value && 'text-muted-foreground',
            className,
          )}
        >
          <CalendarIcon className="mr-2 h-4 w-4" />
          {value ? format(selected as Date, DATE_FORMAT, { locale }) : <span>{placeholder}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected}
          locale={locale}
          onSelect={(d) => {
            onChange(d ? format(d, DATE_FORMAT) : '');
            setOpen(false);
          }}
          footer={
            value ? (
              <div className="border-t p-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                  }}
                >
                  {t('clearDate')}
                </Button>
              </div>
            ) : undefined
          }
        />
      </PopoverContent>
    </Popover>
  );
}
