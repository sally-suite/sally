import React, { useState } from 'react';
import { Bot, Users } from 'lucide-react';
import type { DocumentChatMode } from 'chat-list/utils/document-collaboration';
import { cn } from 'chat-list/lib/utils';
import DocumentRoomRoster from 'chat-list/components/document-room-roster/index.enter';
import {
  formatUnreadBadgeCount,
  UnreadCountBadge,
} from 'chat-list/components/document-room-unread/unread-badges.enter';
import { useDocumentRoomCollab } from 'chat-list/components/document-room-collab/context.enter';

/** Enterprise: room/solo switch; online roster on 协作 tab. Unread counts live on chat list bar only. */
export function DocumentChatModeSwitch({
  mode,
  onChange,
  onlineCount,
  className,
}: {
  mode: DocumentChatMode;
  onChange: (mode: DocumentChatMode) => void;
  onlineCount?: number;
  className?: string;
}) {
  const [rosterOpen, setRosterOpen] = useState(false);
  const collab = useDocumentRoomCollab();
  const showUnreadOnTab =
    mode === 'room' && collab?.enabled && collab.trackUnread;
  const roomUnread = showUnreadOnTab ? collab.roomUnread : 0;
  const mentionUnread = showUnreadOnTab ? collab.mentionUnread : 0;
  const unreadTooltip =
    roomUnread > 0 || mentionUnread > 0
      ? mentionUnread > 0
        ? `${roomUnread} 条新讨论，其中 ${mentionUnread} 条 @你`
        : `${roomUnread} 条新讨论`
      : undefined;
  const showOnline = typeof onlineCount === 'number' && onlineCount > 0;
  const onlineTitle = showOnline
    ? `当前在线编辑人数（按账号去重）：${onlineCount}`
    : undefined;

  const tabBase =
    'relative inline-flex h-7 items-center justify-center gap-1 rounded-full px-2.5 text-[11px] font-medium transition-all duration-150';
  const tabSelected = 'bg-white text-primary shadow-sm dark:bg-slate-900 dark:text-primary';
  const tabIdle =
    'bg-transparent text-muted-foreground hover:text-foreground dark:hover:text-slate-200';

  return (
    <div className={cn('inline-flex shrink-0 items-center gap-1', className)}>
      <DocumentRoomRoster open={rosterOpen} onOpenChange={setRosterOpen} />
      <div
        className={cn(
          'inline-flex shrink-0 items-center gap-0.5 rounded-full bg-primary/10 dark:bg-primary/15 p-0.5',
        )}
        role="group"
        aria-label="选择工作模式"
      >
        <button
          type="button"
          aria-pressed={mode === 'room'}
          title={
            unreadTooltip || onlineTitle
          }
          className={cn(tabBase, mode === 'room' ? tabSelected : tabIdle)}
          onClick={() => onChange('room')}
        >
          <Users className="h-3 w-3 shrink-0" strokeWidth={2} />
          <span>协作</span>
          {showUnreadOnTab && (roomUnread > 0 || mentionUnread > 0) && (
            <span className="inline-flex items-center gap-0.5">
              {roomUnread > 0 && (
                <UnreadCountBadge count={roomUnread} variant="room" title={unreadTooltip} />
              )}
              {mentionUnread > 0 && (
                <UnreadCountBadge
                  count={mentionUnread}
                  variant="mention"
                  prefix="@"
                  title={unreadTooltip}
                />
              )}
            </span>
          )}
          {showOnline && !(showUnreadOnTab && (roomUnread > 0 || mentionUnread > 0)) && (
            <span
              role="button"
              tabIndex={0}
              className={cn(
                'inline-flex min-w-[16px] h-4 items-center justify-center rounded-full px-0.5 text-[10px] font-semibold leading-none cursor-pointer tabular-nums',
                mode === 'room'
                  ? 'bg-primary/10 text-primary hover:bg-primary/20'
                  : 'bg-white/70 text-muted-foreground dark:bg-white/10',
              )}
              title="查看在线协作者"
              onClick={(e) => {
                e.stopPropagation();
                setRosterOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  setRosterOpen(true);
                }
              }}
            >
              {formatUnreadBadgeCount(onlineCount!)}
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
          <span>仅 AI</span>
        </button>
      </div>
    </div>
  );
}
