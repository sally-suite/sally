import React, { useContext } from 'react';
import { ChatContext } from 'chat-list/store/chatContext';
import { Play, Trash2 } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import {
  getOutboundQueuePreview,
  shouldShowOutboundQueuePanel,
} from 'chat-list/hook/useOutboundMessageQueue';
import { useTranslation } from 'react-i18next';

export default function MessageOutboundQueue() {
  const { t } = useTranslation('base');
  const {
    outboundQueue,
    executeOutboundMessage,
    removeOutboundMessage,
    resumeOutboundQueue,
    outboundDispatchPaused,
    typing,
    status,
  } = useContext(ChatContext);

  const items = outboundQueue || [];
  const panelVisible = shouldShowOutboundQueuePanel(
    items,
    outboundDispatchPaused === true
  );
  if (!panelVisible) {
    return null;
  }

  const agentBusy = typing || status !== 'done';
  const pendingCount = items.filter((item) => item.status === 'pending').length;
  const showResumeAll = outboundDispatchPaused && pendingCount > 0;

  return (
    <div className="mx-1 mb-1 border border-slate-200 dark:border-border rounded-xl bg-white/95 dark:bg-card/95 backdrop-blur-md max-h-40 overflow-y-auto">
      <div className="px-2 py-1.5 text-[11px] font-medium text-slate-500 dark:text-muted-foreground border-b border-slate-100 dark:border-border flex items-center justify-between gap-2">
        <span>
          {t('chat.outboundQueue.title', { defaultValue: 'Message queue' })}
          <span className="ml-1 text-slate-400">({items.length})</span>
        </span>
        {showResumeAll && (
          <button
            type="button"
            disabled={agentBusy}
            onClick={() => resumeOutboundQueue?.()}
            className={cn(
              'flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium shrink-0',
              agentBusy
                ? 'text-slate-300 dark:text-muted-foreground cursor-not-allowed'
                : 'text-primary bg-primary/10 hover:bg-primary/15'
            )}
          >
            <Play size={10} />
            {t('chat.outboundQueue.resumeAll', { defaultValue: 'Resume queue' })}
          </button>
        )}
      </div>
      <div className="p-1 space-y-0.5">
        {items.map((item) => {
          const isRunning = item.status === 'running';
          const isInterrupted = !isRunning && item.interrupted === true;
          const runTitle = isInterrupted
            ? t('chat.outboundQueue.resumeOne', { defaultValue: 'Continue' })
            : t('chat.outboundQueue.run', { defaultValue: 'Run' });
          return (
            <div
              key={item.id}
              className="flex items-center gap-2 px-1.5 py-1 rounded-lg hover:bg-slate-50 dark:hover:bg-accent transition-colors group/item"
            >
              <div
                className={cn(
                  'w-1.5 h-1.5 rounded-full flex-shrink-0',
                  isRunning
                    ? 'bg-primary animate-pulse'
                    : isInterrupted
                      ? 'bg-orange-400'
                      : 'bg-amber-400'
                )}
              />
              <span
                className={cn(
                  'flex-1 min-w-0 text-[11px] leading-tight truncate text-slate-600 dark:text-foreground',
                  isRunning && 'text-primary',
                  isInterrupted && 'text-orange-600 dark:text-orange-400'
                )}
              >
                {getOutboundQueuePreview(item.message)}
                {isRunning && (
                  <span className="ml-1.5 text-[10px] text-primary/80 font-medium">
                    {t('chat.outboundQueue.running', { defaultValue: 'Running' })}
                  </span>
                )}
                {isInterrupted && (
                  <span className="ml-1.5 text-[10px] text-orange-500/90 font-medium">
                    {t('chat.outboundQueue.stopped', { defaultValue: 'Stopped' })}
                  </span>
                )}
              </span>
              {!isRunning && (
                <button
                  type="button"
                  disabled={agentBusy}
                  title={runTitle}
                  onClick={() => executeOutboundMessage?.(item.id)}
                  className={cn(
                    'p-1 rounded transition-colors shrink-0',
                    isInterrupted || outboundDispatchPaused ? 'opacity-100' : '',
                    agentBusy
                      ? 'text-slate-300 dark:text-muted-foreground cursor-not-allowed'
                      : isInterrupted
                        ? 'text-orange-600 hover:bg-orange-500/10 dark:text-orange-400'
                        : 'text-primary hover:bg-primary/10'
                  )}
                >
                  <Play size={12} />
                </button>
              )}
              {!isRunning && (
                <button
                  type="button"
                  title={t('chat.outboundQueue.remove', { defaultValue: 'Remove' })}
                  onClick={() => removeOutboundMessage?.(item.id)}
                  className="opacity-0 group-hover/item:opacity-100 p-1 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-500 text-slate-300 dark:text-muted-foreground rounded transition-all"
                >
                  <Trash2 size={11} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
