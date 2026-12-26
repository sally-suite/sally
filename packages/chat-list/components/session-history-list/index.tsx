import React from 'react';
import {
  MessageSquare,
  Trash2,
  Pin,
  Loader2,
  X,
  ChevronDown,
  ChevronRight,
  Check,
  AlertCircle,
  Minus,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
import { useSessionHistory } from './use-session-history';
import { useSessionRunningIndicator } from 'chat-list/hook/useSessionRunningIndicator';
import { SubRunInfo } from 'chat-list/service/session';

// Sub-agent fork (design §6.6): per-status icon for child-run tree entries.
const SubRunStatusIcon = ({ status }: { status: SubRunInfo['status'] }) => {
  switch (status) {
    case 'running':
      return <Loader2 size={11} className="animate-spin text-emerald-500 flex-shrink-0" />;
    case 'completed':
      return <Check size={11} className="text-emerald-500 flex-shrink-0" />;
    case 'partial':
      return <AlertCircle size={11} className="text-amber-500 flex-shrink-0" />;
    case 'error':
      return <X size={11} className="text-red-500 flex-shrink-0" />;
    default:
      return <Minus size={11} className="text-gray-400 flex-shrink-0" />;
  }
};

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
    expandedIds,
    toggleExpanded,
    subRunsByParent,
    loadingSubRunIds,
    restoreSubSession,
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
              const subCount = sess.subCount ?? 0;
              const isExpanded = expandedIds.includes(sess.id);
              const subRuns = subRunsByParent[sess.id];
              const loadingSubRuns = loadingSubRunIds.includes(sess.id);
              return (
                <React.Fragment key={sess.id}>
                <div
                  onClick={() => restoreSession(sess)}
                  className={cn(
                    'group relative flex flex-row items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left cursor-pointer transition-all duration-150',
                    isActive
                      ? 'bg-gray-200/70 text-gray-900 font-medium dark:bg-accent dark:text-foreground'
                      : 'text-gray-600 hover:bg-gray-150 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground',
                  )}
                >
                  {/* Sub-agent fork tree: expand chevron only when the session has child runs */}
                  {subCount > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleExpanded(sess);
                      }}
                      className="flex-shrink-0 p-0.5 rounded text-gray-400 hover:text-gray-600 dark:text-muted-foreground dark:hover:text-foreground transition-colors"
                      title={t('common.sub_runs_toggle', 'Sub-agent runs')}
                      aria-expanded={isExpanded}
                    >
                      {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </button>
                  )}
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
                {isExpanded && (
                  <div className="ml-7 border-l border-gray-200 dark:border-border pl-1.5 flex flex-col gap-0.5 py-0.5">
                    {/* Spinner only on first load — background refreshes keep the previous list visible */}
                    {loadingSubRuns && !subRuns ? (
                      <div className="flex items-center justify-center py-1.5">
                        <Loader2 className="animate-spin h-3 w-3 text-gray-400" />
                      </div>
                    ) : !subRuns || subRuns.length === 0 ? (
                      <span className="px-2 py-1 text-[11px] text-gray-400 italic dark:text-muted-foreground">
                        {t('common.sub_runs_empty', 'No sub-agent runs')}
                      </span>
                    ) : (
                      subRuns.map((sub) => (
                        <div
                          key={sub.childSessionId}
                          onClick={() => restoreSubSession(sess, sub)}
                          className={cn(
                            'group flex flex-row items-center gap-1.5 px-2 py-1.5 rounded-md text-[11px] text-left cursor-pointer transition-colors duration-150',
                            activeConversationId === sub.childSessionId
                              ? 'bg-gray-200/70 text-gray-900 dark:bg-accent dark:text-foreground'
                              : 'text-gray-500 hover:bg-gray-150 hover:text-gray-900 dark:text-muted-foreground dark:hover:bg-accent dark:hover:text-foreground',
                          )}
                        >
                          <SubRunStatusIcon status={sub.status} />
                          <span className="truncate flex-1 leading-tight">{sub.task}</span>
                          <span className="flex-shrink-0 px-1 py-px rounded bg-gray-200/80 text-[9px] uppercase tracking-wide text-gray-500 dark:bg-accent dark:text-muted-foreground">
                            {sub.agent}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
                </React.Fragment>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}