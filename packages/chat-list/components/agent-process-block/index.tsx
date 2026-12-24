import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Loader2 } from 'lucide-react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { IChatMessage } from 'chat-list/types/message';
import Thinking from 'chat-list/components/thinking-message';
import ToolMessage from 'chat-list/components/tool-message';
import { thinkingPayloadFromMessage } from 'chat-list/components/structured-message-render';
import {
  blockHasRunning,
  blockTaskDurationMs,
  countThinkingInBlock,
  countToolsInBlock,
  isThinkingMessage,
  isTurnResultMessage,
} from 'chat-list/utils/group-messages-for-render';

export interface AgentProcessBlockProps {
  messages: IChatMessage[];
}

function formatDurationMs(ms: number): string {
  if (ms <= 0) return '';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const m = Math.floor(ms / 60_000);
  const s = Math.round((ms % 60_000) / 1000);
  return `${m}m${String(s).padStart(2, '0')}s`;
}

function collectThinkingPreview(msgs: IChatMessage[], maxLen = 480): string {
  const parts: string[] = [];
  for (const m of msgs) {
    if (!isThinkingMessage(m)) continue;
    const chunk = String(thinkingPayloadFromMessage(m)?.content ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    if (chunk) parts.push(chunk);
  }
  return parts.join('\n\n').trim().slice(0, maxLen);
}

function buildTaskHeadline(
  msgs: IChatMessage[],
  t: TFunction<'base'>,
): {
  label: string;
  thinkPreview: string;
  subPreview: string;
  running: boolean;
} {
  const running = blockHasRunning(msgs);
  const toolCount = countToolsInBlock(msgs);
  const thinkCount = countThinkingInBlock(msgs);
  const thinkPreview = collectThinkingPreview(msgs);
  const taskMs = blockTaskDurationMs(msgs);
  const dur = formatDurationMs(taskMs);

  if (running) {
    const runningTool = [...msgs].reverse().find((m) => m.type === 'tool' && m.tool?.status === 'running');
    const label = runningTool?.tool
      ? t('chat.agentProcess.runningTool', {
          name: runningTool.tool.title || runningTool.tool.name,
        })
      : thinkCount > 0
        ? t('chat.agentProcess.runningThinking')
        : t('chat.agentProcess.running');
    return {
      label,
      thinkPreview,
      subPreview: runningTool?.tool?.summary ?? '',
      running: true,
    };
  }

  const meta: string[] = [
    dur ? t('chat.agentProcess.taskDuration', { duration: dur }) : t('chat.agentProcess.taskDone'),
  ];
  if (toolCount > 0) meta.push(t('chat.agentProcess.tools', { count: toolCount }));
  if (thinkCount > 0 && !thinkPreview) {
    meta.push(
      thinkCount === 1
        ? t('chat.agentProcess.thinkingIncluded')
        : t('chat.agentProcess.thinkingCount', { count: thinkCount }),
    );
  }

  let subPreview = '';
  if (!thinkPreview && toolCount > 0) {
    subPreview = msgs
      .filter((m) => m.type === 'tool' && m.tool?.name)
      .map((m) => m.tool!.title || m.tool!.name)
      .slice(-3)
      .join(' → ');
  }

  return {
    label: meta.join(' · '),
    thinkPreview,
    subPreview,
    running: false,
  };
}

function IntermediateAssistantLine({ msg }: { msg: IChatMessage }) {
  const text = String(msg.content ?? msg.text ?? '').trim();
  if (!text || text === '(tool-only turn)' || text === '...') return null;
  return (
    <div className="text-xs text-gray-500 dark:text-muted-foreground whitespace-pre-wrap leading-relaxed py-1 pl-1 border-l border-gray-100 dark:border-border">
      {text}
    </div>
  );
}

function ProcessSegment({ msg }: { msg: IChatMessage }) {
  const th = thinkingPayloadFromMessage(msg);
  if (th) return <Thinking {...th} />;
  if (msg.type === 'tool' && msg.tool) return <ToolMessage tool={msg.tool} />;
  if (isTurnResultMessage(msg)) return <IntermediateAssistantLine msg={msg} />;
  return null;
}

export default function AgentProcessBlock({ messages }: AgentProcessBlockProps) {
  const { t, i18n } = useTranslation('base');
  const headline = useMemo(
    () => buildTaskHeadline(messages, t),
    [messages, t, i18n.language],
  );
  const [open, setOpen] = useState(false);

  if (messages.length === 0) return null;

  return (
    <div className="flex flex-col w-full my-1 max-w-[680px]">
      <button
        type="button"
        className="flex items-start gap-2 w-full text-left py-1.5 select-none text-gray-500 hover:text-gray-700 dark:text-muted-foreground dark:hover:text-gray-300 transition-colors"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="flex items-center justify-center w-4 h-4 shrink-0 text-gray-400 mt-0.5">
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </span>
        <div className="flex-1 min-w-0 flex flex-col gap-1">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="text-sm font-medium text-gray-600 dark:text-foreground">{headline.label}</span>
            {headline.running && (
              <Loader2 size={14} className="animate-spin text-gray-400 shrink-0" />
            )}
          </div>
          {!open && headline.thinkPreview ? (
            <p className="text-xs text-gray-500 dark:text-muted-foreground whitespace-pre-wrap leading-relaxed line-clamp-4 m-0">
              {headline.thinkPreview}
            </p>
          ) : null}
          {!open && !headline.thinkPreview && headline.subPreview ? (
            <p className="text-xs text-gray-400 dark:text-muted-foreground line-clamp-2 m-0">{headline.subPreview}</p>
          ) : null}
        </div>
      </button>

      {open && (
        <div className="pl-5 space-y-0.5 border-l border-gray-100 dark:border-border ml-2 mt-0.5">
          {messages.map((msg) => (
            <div key={msg._id} className="min-w-0">
              <ProcessSegment msg={msg} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}