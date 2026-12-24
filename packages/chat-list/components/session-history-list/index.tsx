import React from 'react';
import { MessageSquare, Trash2, Pin, Loader2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
import { useSessionHistory } from './use-session-history';
import { useSessionRunningIndicator } from 'chat-list/hook/useSessionRunningIndicator';

interface SessionHistoryListProps {
  onClose?: () => void;
  className?: string;
  /** Show a header row with title + close (e.g. right drawer). */
  showHeader?: boolean;
  /** Show the uppercase "Chat History" label above the list (sidebar embed). */
  showTitle?: boolean;
}

export default function SessionHistoryList({
  onClose,
  className,
  showHeader = false,
  showTitle = true,
}: SessionHistoryListProps) {
  const { t } = useTranslation('base');
  const {
    sessions,
    loadingSessions,
    restoreSession,
    removeSession,
    togglePinSession,
    activeConversationId,
  } = useSessionHistory(onClose);
  // 会话「运行中」标记：本地 per-session 实时状态优先，服务端 /statuses
  // 快照兜底（页面刷新后本地 Map 为空），详见 hook 内说明。
  const isSessionRunning = useSessionRunningIndicator(activeConversationId);

  return (
    <div className={cn('flex flex-col h-full min-h-0', className)}>
      {showHeader && (
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-border shrink-0">
          <h2 className="text-sm font-semibold dark:text-foreground">
            {t('common.chat_history', 'Chat History')}
          </h2>
          {onClose && (
            <button
              type="button"
              className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-accent"
              onClick={onClose}
              aria-label={t('common.close', 'Close')}
            >
              <X size={18} />
            </button>
          )}
        </div>
      )}
      {/* Sidebar embed (!showHeader): parent nav already has px-3 — match ProjectList layout. */}
      <div
        className={cn(
          'flex flex-col min-h-0',
          showHeader ? 'flex-1 overflow-y-auto px-3 py-2' : 'gap-1',
        )}
      >
        {!showHeader && showTitle && (
          <span className="px-2 text-[11px] font-semibold text-gray-400 uppercase tracking-wider dark:text-muted-foreground">
            {t('common.chat_history', 'Chat History')}
          </span>
        )}
        <div className="flex flex-col gap-0.5 mt-1">
          {loadingSessions && sessions.length === 0 ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="animate-spin h-4 w-4 text-gray-400 dark:text-muted-foreground" />
            </div>
          ) : sessions.length === 0 ? (
            <span className="px-2 py-2 text-xs text-gray-400 italic dark:text-muted-foreground">
              No history
            </span>
          ) : (
            sessions.map((sess) => {
              const firstMessage =
                typeof sess.messages[0]?.content === 'string'
                  ? sess.messages[0].content
                  : 'New conversation';
              const isActive = activeConversationId === sess.id;
              return (
                <div
                  key={sess.id}
                  onClick={() => restoreSession(sess)}
                  className={cn(
                    'group relative flex flex-row items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left cursor-pointer transition-all duration-150',
                    isActive
                      ? 'bg-gray-200/70 text-gray-900 font-medium dark:bg-accent dark:text-foreground'
                      : 'text-gray-600 hover:bg-gray-150 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground',
                  )}
                >
                  {/* Agent 运行中标记：本地实时状态优先，服务端兜底（刷新后）；运行中时会话图标替换为旋转 Loading */}
                  {isSessionRunning(sess.id) ? (
                    <Loader2
                      size={13}
                      className="animate-spin text-emerald-500 flex-shrink-0 mt-0.5"
                    />
                  ) : (
                    <MessageSquare
                      size={13}
                      className="text-gray-400 flex-shrink-0 mt-0.5 dark:text-muted-foreground"
                    />
                  )}
                  {sess.pinned ? (
                    <>
                      <span className="truncate flex-1 leading-tight">{firstMessage}</span>
                      <button
                        type="button"
                        onClick={(e) => togglePinSession(sess, e)}
                        className="flex-shrink-0 p-0.5 rounded bg-white/80 hover:bg-gray-200 text-primary dark:bg-card/80 dark:hover:bg-accent transition-all"
                        title="Unpin"
                      >
                        <Pin size={12} className="fill-primary rotate-45 dark:fill-primary" />
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="truncate flex-1 leading-tight group-hover:pr-7 transition-all">
                        {firstMessage}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => togglePinSession(sess, e)}
                        className="absolute right-7 top-1/2 -translate-y-1/2 p-0.5 rounded bg-white/80 hover:bg-gray-200 transition-all dark:bg-card/80 dark:hover:bg-accent opacity-0 group-hover:opacity-100 text-gray-400 hover:text-gray-600 dark:text-muted-foreground dark:hover:text-foreground"
                        title="Pin"
                      >
                        <Pin size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => removeSession(sess.id, e)}
                        className="absolute right-1 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 p-0.5 rounded bg-white/80 hover:bg-red-50 hover:text-red-500 transition-all dark:bg-card/80 dark:hover:bg-red-950/40 text-gray-400 dark:text-muted-foreground"
                        title="Delete"
                      >
                        <Trash2 size={12} />
                      </button>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}