import React from 'react';
import { Bot, Users } from 'lucide-react';
import { Button } from 'chat-list/components/ui/button';
import type { DocumentChatMode } from 'chat-list/utils/document-collaboration';
import { formatAgentMentionForPlugin } from 'chat-list/utils/agent-mention';
import { cn } from 'chat-list/lib/utils';

export interface DocumentChatModeGateProps {
  onlineCount: number;
  onChoose: (mode: DocumentChatMode) => void;
  /** Full @mention from current assistant plugin (admin display name is separate). */
  agentMention?: string;
  className?: string;
}

/**
 * Shown when other editors are online — pick shared chat vs private AI chat.
 */
const DocumentChatModeGate: React.FC<DocumentChatModeGateProps> = ({
  onlineCount,
  onChoose,
  agentMention = formatAgentMentionForPlugin({ action: 'sally', name: 'Sally' } as import('chat-list/types/plugin').IChatPlugin),
  className,
}) => {
  return (
    <div
      className={cn(
        'flex flex-1 min-h-0 flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-muted/30 to-background',
        className,
      )}
    >
      <p className="text-sm font-medium text-foreground mb-1">当前有其他人在编辑此文档</p>
      <p className="text-xs text-muted-foreground max-w-[280px] mb-6 leading-relaxed">
        文档内容仍会实时协同（约 {onlineCount} 人在线）。请选择右侧聊天的方式：
      </p>
      <div className="flex flex-col gap-3 w-full max-w-[300px]">
        <button
          type="button"
          onClick={() => onChoose('room')}
          className={cn(
            'flex items-start gap-3 rounded-lg border border-border bg-card p-4 text-left',
            'hover:border-primary/40 hover:bg-primary/5 transition-colors',
          )}
        >
          <Users className="h-5 w-5 shrink-0 text-primary mt-0.5" />
          <div>
            <div className="text-sm font-medium text-foreground">协作沟通</div>
            <div className="text-xs text-muted-foreground mt-1">
              聊天与 AI 回复按规则同步给在线编辑者；改文档请 {agentMention}。
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => onChoose('solo')}
          className={cn(
            'flex items-start gap-3 rounded-lg border border-border bg-card p-4 text-left',
            'hover:border-primary/40 hover:bg-primary/5 transition-colors',
          )}
        >
          <Bot className="h-5 w-5 shrink-0 text-primary mt-0.5" />
          <div>
            <div className="text-sm font-medium text-foreground">仅与 AI 沟通</div>
            <div className="text-xs text-muted-foreground mt-1">
              对话仅在本页可见，不会出现在他人文档聊天中；可直接让 AI 改稿。
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};

export default DocumentChatModeGate;

function formatOnlineBadge(count: number): string {
  if (count > 9) return '9+';
  return String(count);
}

/** Compact room / solo switch for the chat column header area. */
export function DocumentChatModeSwitch({
  mode,
  onChange,
  onlineCount,
  className,
}: {
  mode: DocumentChatMode;
  onChange: (mode: DocumentChatMode) => void;
  /** Shown on the 协作 tab when canEdit (deduped editor count). */
  onlineCount?: number;
  className?: string;
}) {
  const showOnline = typeof onlineCount === 'number' && onlineCount >= 0;
  const onlineTitle = showOnline
    ? `当前在线编辑人数（按账号去重）：${onlineCount}`
    : undefined;

  const tabBase =
    'h-7 px-2.5 rounded-sm font-medium transition-colors text-muted-foreground hover:text-foreground hover:bg-muted/70';
  const tabSelected =
    'bg-primary text-primary-foreground shadow-sm hover:bg-primary hover:text-primary-foreground';

  return (
    <div
      className={cn(
        'inline-flex rounded-md border border-border bg-muted/60 dark:bg-muted/40 p-0.5 text-[11px]',
        className,
      )}
      role="tablist"
      aria-label="Document chat mode"
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        role="tab"
        aria-selected={mode === 'room'}
        title={onlineTitle}
        className={cn(tabBase, mode === 'room' && tabSelected)}
        onClick={() => onChange('room')}
      >
        <span className="relative inline-flex items-center">
          <Users className="h-3 w-3 mr-1 inline" />
          协作
          {showOnline && (
            <span
              className={cn(
                'absolute -top-1.5 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full text-[9px] flex items-center justify-center font-semibold leading-none',
                mode === 'room'
                  ? 'bg-primary-foreground text-primary'
                  : 'bg-muted-foreground/90 text-background',
              )}
              aria-hidden
            >
              {formatOnlineBadge(onlineCount!)}
            </span>
          )}
        </span>
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        role="tab"
        aria-selected={mode === 'solo'}
        className={cn(tabBase, mode === 'solo' && tabSelected)}
        onClick={() => onChange('solo')}
      >
        <Bot className="h-3 w-3 mr-1 inline" />
        仅 AI
      </Button>
    </div>
  );
}
