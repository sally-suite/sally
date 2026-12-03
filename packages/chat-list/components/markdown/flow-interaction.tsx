import React, { useMemo, useState } from 'react';
import { Send } from 'lucide-react';
import { Button } from 'chat-list/components/ui/button';
import { Input } from 'chat-list/components/ui/input';
import { Card } from 'chat-list/components/ui/card';
import { useTranslation } from 'react-i18next';

/** MarkdownFlow interaction tags (see markdownflow.ai spec). */

export interface IFlowOption {
  label: string;
  value: string;
  isInput: boolean;
}

export interface IFlowInteractionData {
  options: IFlowOption[];
  multi: boolean;
  hasInput: boolean;
  variable?: string;
  raw: string;
}

export type FlowActionHandler = (value: string, data: IFlowInteractionData) => void;

const VAR_PREFIX_RE = /^%?\{\{([^}]+)\}\}\s*/;
const ID_SUFFIX_RE = /^(.*?)(?:\/\/([\w-]+))?\s*$/;

export function extractFlowContent(children: React.ReactNode): string {
  if (typeof children === 'string' || typeof children === 'number') {
    return String(children);
  }
  if (Array.isArray(children)) {
    return children.map((c) => extractFlowContent(c)).join('');
  }
  if (React.isValidElement(children)) {
    return extractFlowContent((children.props as any)?.children);
  }
  return '';
}

export function parseFlowInteraction(raw: string): IFlowInteractionData {
  const data: IFlowInteractionData = {
    options: [],
    multi: false,
    hasInput: false,
    raw,
  };
  if (!raw || !raw.trim()) {
    return data;
  }

  let content = raw.trim();
  const m = content.match(/^\?\[([\s\S]*?)]?$/);
  if (m) {
    content = m[1];
  }

  const varMatch = content.match(VAR_PREFIX_RE);
  if (varMatch && content.trimStart().startsWith('%')) {
    data.variable = varMatch[1];
    content = content.slice(varMatch[0].length);
  }

  const segments = content.includes('||')
    ? content.split('||')
    : content.split('|');
  data.multi = content.includes('||');

  data.options = segments
    .map((seg) => seg.trim())
    .filter(Boolean)
    .map((seg) => {
      if (seg.startsWith('...')) {

        return { label: seg.slice(3).trim(), value: '', isInput: true };
      }
      const im = seg.match(ID_SUFFIX_RE);
      return {
        label: (im?.[1] || seg).trim(),
        value: (im?.[2] || im?.[1] || seg).trim(),
        isInput: false,
      };
    });

  data.hasInput = data.options.some((o) => o.isInput);
  return data;
}


interface IFlowInteractionProps {
  children?: React.ReactNode;
  onAction?: FlowActionHandler;
  disabled?: boolean;
}

export default function FlowInteraction({ children, onAction, disabled }: IFlowInteractionProps) {
  const rawContent = useMemo(() => extractFlowContent(children), [children]);
  const data = useMemo(() => parseFlowInteraction(rawContent), [rawContent]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [inputValue, setInputValue] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const { t } = useTranslation('base');
  const locked = disabled;

  const inputOption = data.options.find((o) => o.isInput);
  const buttonOptions = data.options.filter((o) => !o.isInput);
  const isMultiMode = data.multi;

  const submit = (value: string) => {
    if (locked || !value.trim()) return;
    setSubmitted(true);
    onAction && onAction(value, data);
  };

  const handleSingleClick = (opt: IFlowOption) => {
    if (locked) return;
    if (data.hasInput) {
      setSelected({ [opt.value]: true });
      if (!inputValue.trim()) {
        submit(opt.value);
      }
      return;
    }
    setSelected({ [opt.value]: true });
    submit(opt.value);
  };

  const handleToggle = (opt: IFlowOption) => {
    if (locked) return;
    setSelected((prev) => ({ ...prev, [opt.value]: !prev[opt.value] }));
  };

  const handleMultiSubmit = () => {
    if (locked) return;
    if (isMultiMode && submitted) return;
    const picked = buttonOptions.filter((o) => selected[o.value]).map((o) => o.value);
    if (inputValue.trim()) {
      picked.push(inputValue.trim());
    }
    submit(picked.join(', '));
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleMultiSubmit();
    }
  };

  if (!data.options.length) {
    return (
      <div className="my-2 flex items-center gap-1">
        <span className="h-8 w-16 rounded-sm bg-slate-100 dark:bg-secondary animate-pulse" />
        <span className="h-8 w-16 rounded-sm bg-slate-100 dark:bg-secondary animate-pulse" />
      </div>
    );
  }

  return (
    <Card className="my-2 p-2 rounded-xl">
      <div className="flex flex-wrap items-center gap-2">
        {buttonOptions.map((opt) => {
          const active = !!selected[opt.value];
          return (
            <Button
              key={opt.value}
              type="button"
              variant={active ? 'default' : 'outline'}
              size="sm"
              disabled={locked}
              onClick={() => (isMultiMode ? handleToggle(opt) : handleSingleClick(opt))}
              className="rounded-sm"
            >
              {opt.label}
            </Button>
          );
        })}

        {inputOption && (
          <div className="flex items-center gap-1 flex-1 min-w-[160px]">
            <Input
              type="text"
              value={inputValue}
              disabled={locked}
              placeholder={inputOption.label || '请输入...'}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleInputKeyDown}
              className="rounded-sm h-8"
            />
            <Button
              type="button"
              size="sm"
              disabled={locked}
              onClick={handleMultiSubmit}
              className="rounded-sm h-8 w-8 p-0 shrink-0"
            >
              <Send size={14} />
            </Button>
          </div>
        )}

        {isMultiMode && !inputOption && (
          <Button
            type="button"
            size="sm"
            disabled={locked}
            onClick={handleMultiSubmit}
            className="rounded-sm"
          >
            {t('common.confirm', 'Confirm')}
          </Button>
        )}
      </div>
      {/* {submitted && (
        <div className="mt-1 text-xs text-muted-foreground">
          {t('common.submitted', 'Submitted')}
        </div>
      )} */}
    </Card>
  );
}
