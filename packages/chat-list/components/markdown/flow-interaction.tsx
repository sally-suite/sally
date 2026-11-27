import React, { useMemo, useState } from 'react';
import { Send } from 'lucide-react';
import { Button } from 'chat-list/components/ui/button';
import { Input } from 'chat-list/components/ui/input';
import { Card } from 'chat-list/components/ui/card';
import { useTranslation } from 'react-i18next';

/**
 * MarkdownFlow 交互语法支持
 * 语法参考: https://markdownflow.ai/docs/zh/specification/interaction/
 *
 * 模型输出格式:
 *   <mdflow>?[按钮1 | 按钮2 | 按钮3]</mdflow>          按钮单选
 *   <mdflow>?[选项1 || 选项2 || 选项3]</mdflow>        选项多选
 *   <mdflow>?[...在此输入文本]</mdflow>                输入框
 *   <mdflow>?[先生 | 女士 | 博士 | ...其他（请说明）]</mdflow>  组合
 *   <mdflow>?[小//S | 中//M | 大//L]</mdflow>          按钮 ID
 *   <mdflow>?[%{{共享选择}} 是 | 否]</mdflow>           变量存储
 */

export interface IFlowOption {
  /** 显示文本 */
  label: string;
  /** 提交值（默认等于 label，带 //id 时为 id） */
  value: string;
  /** 是否为输入框（...提示） */
  isInput: boolean;
}

export interface IFlowInteractionData {
  options: IFlowOption[];
  /** 是否多选（|| 分隔） */
  multi: boolean;
  /** 内容中是否包含输入框 */
  hasInput: boolean;
  /** %{{变量名}} 存储变量名 */
  variable?: string;
  /** 原始内容 */
  raw: string;
}

/** 提交回调：value 为选中的值（多选为逗号分隔字符串），data 为完整解析结果 */
export type FlowActionHandler = (value: string, data: IFlowInteractionData) => void;

const VAR_PREFIX_RE = /^%?\{\{([^}]+)\}\}\s*/;
const ID_SUFFIX_RE = /^(.*?)(?:\/\/([\w-]+))?\s*$/;

/** 从 <mdflow> 标签内容中提取文本 */
export function extractFlowContent(children: React.ReactNode): string {
  if (typeof children === 'string' || typeof children === 'number') {
    return String(children);
  }
  if (Array.isArray(children)) {
    return children.map((c) => extractFlowContent(c)).join('');
  }
  if (React.isValidElement(children)) {
    // rehypeRaw 解析后，文本位于元素的 children 中
    return extractFlowContent((children.props as any)?.children);
  }
  return '';
}

/** 解析 ?[...] 内部的原始内容，流式未闭合内容也能尽量渲染出已到达的部分 */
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
  // 去掉可能包裹的 ?[ ... ]（允许流式时缺少右括号）
  const m = content.match(/^\?\[([\s\S]*?)]?$/);
  if (m) {
    content = m[1];
  }

  // 提取 %{{变量名}} 存储前缀
  const varMatch = content.match(VAR_PREFIX_RE);
  if (varMatch && content.trimStart().startsWith('%')) {
    data.variable = varMatch[1];
    content = content.slice(varMatch[0].length);
  }

  // 多选用 || 分隔，单选用 | 分隔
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
  /** <mdflow>...</mdflow> 标签内的内容 */
  children?: React.ReactNode;
  /** 用户提交结果回调 */
  onAction?: FlowActionHandler;
  /** 外部禁用（如 AI 正在回复） */
  disabled?: boolean;
}

export default function FlowInteraction({ children, onAction, disabled }: IFlowInteractionProps) {
  const rawContent = useMemo(() => extractFlowContent(children), [children]);
  const data = useMemo(() => parseFlowInteraction(rawContent), [rawContent]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [inputValue, setInputValue] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const { t } = useTranslation('base');
  // 仅外部禁用（如 AI 正在回复）时锁定交互，提交后仍允许重新选择
  const locked = disabled;

  const inputOption = data.options.find((o) => o.isInput);
  const buttonOptions = data.options.filter((o) => !o.isInput);
  const isMultiMode = data.multi;

  const submit = (value: string) => {
    if (locked || !value.trim()) return;
    setSubmitted(true);
    onAction && onAction(value, data);
  };

  // 单选按钮：点击立即提交，提交后仍可再次点击重新选择并提交
  const handleSingleClick = (opt: IFlowOption) => {
    if (locked) return;
    if (data.hasInput) {
      // 组合元素：先选中，等待输入框提交（或未填写则直接提交所选）
      setSelected({ [opt.value]: true });
      if (!inputValue.trim()) {
        submit(opt.value);
      }
      return;
    }
    setSelected({ [opt.value]: true });
    submit(opt.value);
  };

  // 多选：切换选中状态，不立即提交
  const handleToggle = (opt: IFlowOption) => {
    if (locked) return;
    setSelected((prev) => ({ ...prev, [opt.value]: !prev[opt.value] }));
  };

  const handleMultiSubmit = () => {
    if (locked) return;
    // 纯多选模式：提交一次后锁定，避免重复提交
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
    // 流式刚开始，内容还没到达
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
