import React, { useEffect } from 'react';
import useChatState from 'chat-list/hook/useChatState';
import { useDocumentRoomCollab } from 'chat-list/components/document-room-collab/context.enter';
import { cn } from 'chat-list/lib/utils';
import { UnreadCountBadge } from 'chat-list/components/document-room-unread/unread-badges.enter';

/** Subscribes chat messages → collab unread store (mount inside ChatProvider). */
const DocumentRoomUnreadSync: React.FC = () => {
  const { messages } = useChatState();
  const collab = useDocumentRoomCollab();

  useEffect(() => {
    if (!collab?.trackUnread || !collab.threadHydrated) return;
    collab.trackMessagesForUnread(messages);
  }, [messages, collab?.trackMessagesForUnread, collab?.trackUnread, collab?.threadHydrated]);

  /** If thread history never reports in, still allow counting live messages. */
  useEffect(() => {
    if (!collab?.trackUnread) return;
    const t = window.setTimeout(() => collab.noteThreadHydrated([]), 8000);
    return () => window.clearTimeout(t);
  }, [collab?.trackUnread, collab?.noteThreadHydrated]);

  return null;
};

export function DocumentRoomCollabBar({ className }: { className?: string }) {
  const collab = useDocumentRoomCollab();
  if (!collab?.trackUnread || !collab.enabled) return null;

  const { messageFilter, setMessageFilter, roomUnread, mentionUnread, markAllRead } = collab;

  const onMarkAllRead = () => {
    if (roomUnread <= 0 && mentionUnread <= 0) return;
    const ok = window.confirm(
      '将在此设备上标记所有协作为已读，其他设备不受影响。继续吗？',
    );
    if (ok) markAllRead();
  };

  return (
    <div
      className={cn(
        'flex shrink-0 items-center gap-1.5 px-2 py-1 border-b border-border/60 bg-muted/20',
        className,
      )}
    >
      <FilterChip
        active={messageFilter === 'all'}
        label="全部"
        count={roomUnread}
        variant="room"
        onClick={() => setMessageFilter('all')}
      />
      <FilterChip
        active={messageFilter === 'mentions'}
        label="@我"
        count={mentionUnread}
        variant="mention"
        onClick={() => setMessageFilter('mentions')}
      />
      {(roomUnread > 0 || mentionUnread > 0) && (
        <button
          type="button"
          className="ml-auto text-[10px] text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
          onClick={onMarkAllRead}
        >
          全部标为已读
        </button>
      )}
    </div>
  );
}

function FilterChip({
  active,
  label,
  count,
  variant,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  variant: 'room' | 'mention';
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors',
        active ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {label}
      {count > 0 && (
        <UnreadCountBadge
          count={count}
          variant={variant}
          prefix={variant === 'mention' ? '@' : undefined}
        />
      )}
    </button>
  );
}

export default DocumentRoomUnreadSync;
