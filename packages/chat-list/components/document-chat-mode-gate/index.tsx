import React from 'react';
import { Bot, Users } from 'lucide-react';
import type { DocumentChatMode } from 'chat-list/utils/document-collaboration';
import { documentAgentMentionLabel } from 'chat-list/utils/agent-mention';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';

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
  // Prefer the admin-overridden agent handle (session / plugin); the literal
  // 'Assistant' is only the last-resort fallback inside documentAgentMentionLabel.
  agentMention = documentAgentMentionLabel(),
  className,
}) => {
  const { t } = useTranslation('base');
  return (
    <div
      className={cn(
        'flex flex-1 min-h-0 flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-muted/30 to-background',
        className,
      )}
    >
      <p className="text-sm font-medium text-foreground mb-1">{t('enterprise.mode_gate_title')}</p>
      <p className="text-xs text-muted-foreground max-w-[280px] mb-6 leading-relaxed">
        {t('enterprise.mode_gate_subtitle', { count: onlineCount })}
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
            <div className="text-sm font-medium text-foreground">{t('enterprise.mode_room_title')}</div>
            <div className="text-xs text-muted-foreground mt-1">
              {t('enterprise.mode_room_desc', { agent: agentMention })}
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
            <div className="text-sm font-medium text-foreground">{t('enterprise.mode_solo_title')}</div>
            <div className="text-xs text-muted-foreground mt-1">
              {t('enterprise.mode_solo_desc')}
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
  const showOnline = typeof onlineCount === 'number' && onlineCount > 0;
  const { t } = useTranslation('base');
  const onlineTitle = showOnline
    ? t('enterprise.mode_online_title', { count: onlineCount })
    : undefined;

  const tabBase =
    'relative inline-flex h-7 items-center justify-center gap-1 rounded-full px-2.5 text-[11px] font-medium transition-all duration-150';
  const tabSelected = 'bg-white text-primary shadow-sm dark:bg-slate-900 dark:text-primary';
  const tabIdle =
    'bg-transparent text-muted-foreground hover:text-foreground dark:hover:text-slate-200';

  return (
    <div
      className={cn(
        'inline-flex shrink-0 items-center gap-0.5 rounded-full overflow-hidden bg-primary/10 dark:bg-primary/15 p-0.5',
        className,
      )}
      role="group"
      aria-label={t('enterprise.mode_switch_group')}
    >
      <button
        type="button"
        aria-pressed={mode === 'room'}
        title={onlineTitle}
        className={cn(tabBase, mode === 'room' ? tabSelected : tabIdle)}
        onClick={() => onChange('room')}
      >
        <Users className="h-3 w-3 shrink-0" strokeWidth={2} />
        <span>{t('enterprise.mode_tab_room')}</span>
        {showOnline && (
          <span
            className={cn(
              'inline-flex min-w-[14px] h-[14px] items-center justify-center rounded-full px-0.5 text-[9px] font-semibold leading-none',
              mode === 'room'
                ? 'bg-primary/10 text-primary'
                : 'bg-white/70 text-muted-foreground dark:bg-white/10',
            )}
          >
            {formatOnlineBadge(onlineCount!)}
          </span>
        )}
      </button>
      <button
        type="button"
        aria-pressed={mode === 'solo'}
        className={cn(tabBase, mode === 'solo' ? tabSelected : tabIdle)}
        onClick={() => onChange('solo')}
      >
        <Bot className="h-3 w-3 shrink-0" strokeWidth={2} />
        <span>{t('enterprise.mode_tab_solo')}</span>
      </button>
    </div>
  );
}
