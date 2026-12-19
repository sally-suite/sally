import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import BaseMessageList from './index.tsx';
import type { IChatMessage } from 'chat-list/types/message';
import { useDocumentRoomCollab } from 'chat-list/components/document-room-collab/context';
import { getDocumentSession } from 'chat-list/utils/document-session';
import { UserContext } from 'chat-list/store/userContext';
import { useDocumentThreadPaging } from 'chat-list/components/document-thread-sync/paging';
import { withDocumentRoomMessageLayout, isOwnDocumentRoomUserMessage } from 'chat-list/utils/document-room-message-layout';
import { useTranslation } from 'react-i18next';

interface Props {
  className?: string;
  messages: IChatMessage[];
  renderMessageContent?: (content: IChatMessage) => React.ReactNode;
}

function shouldForceScrollOnDocumentMessage(
  message: IChatMessage,
  userEmail?: string,
): boolean {
  const session = getDocumentSession();
  if (!session || session.chatMode !== 'room') {
    return message.role === 'user' && message.position === 'right';
  }
  if (message.role !== 'user') {
    return false;
  }
  if (userEmail && session.browserSessionId) {
    return isOwnDocumentRoomUserMessage(message, userEmail, session.browserSessionId);
  }
  return message.position === 'right';
}

function getScrollContainer(root: HTMLDivElement | null): HTMLElement | null {
  if (!root) return null;
  const el = root.querySelector('.message-list');
  return el instanceof HTMLElement ? el : root;
}

/** Enterprise document room: mark messages read when scrolled into view. */
const MessageListEnter: React.FC<Props> = (props) => {
  const { t } = useTranslation('base');
  const collab = useDocumentRoomCollab();
  const { user } = useContext(UserContext);
  const rootRef = useRef<HTMLDivElement>(null);
  const session = getDocumentSession();
  const paging = useDocumentThreadPaging();
  const historyScrollLockRef = useRef<'idle' | 'restore'>('idle');
  const scrollAnchorRef = useRef<{ scrollTop: number; scrollHeight: number } | null>(null);
  const [nearTop, setNearTop] = useState(false);

  const shouldForceScroll = useCallback(
    (message: IChatMessage) => shouldForceScrollOnDocumentMessage(message, user?.email),
    [user?.email],
  );

  const roomLayoutEnabled = Boolean(collab?.enabled && session?.browserSessionId && user?.email);
  const mentionFilter = collab?.trackUnread && collab.messageFilter === 'mentions';

  const messages = useMemo(() => {
    let list = props.messages;
    if (mentionFilter) {
      list = list.filter((m) => collab!.isMessageMentionForMe(m));
    }
    if (roomLayoutEnabled && session?.browserSessionId && user?.email) {
      list = withDocumentRoomMessageLayout(
        list,
        true,
        session.browserSessionId,
        user.email,
      );
    }
    return list;
  }, [
    props.messages,
    mentionFilter,
    roomLayoutEnabled,
    session?.browserSessionId,
    user?.email,
    collab?.isMessageMentionForMe,
  ]);

  useLayoutEffect(() => {
    if (historyScrollLockRef.current !== 'restore' || !scrollAnchorRef.current) return;
    const root = getScrollContainer(rootRef.current);
    if (!root) return;
    const anchor = scrollAnchorRef.current;
    root.scrollTop = anchor.scrollTop + (root.scrollHeight - anchor.scrollHeight);
    scrollAnchorRef.current = null;
  }, [messages]);

  useEffect(() => {
    if (historyScrollLockRef.current === 'restore') {
      historyScrollLockRef.current = 'idle';
    }
  }, [messages]);

  const handleLoadOlder = useCallback(() => {
    if (!paging || paging.loadingOlder) return;
    const root = getScrollContainer(rootRef.current);
    if (root) {
      scrollAnchorRef.current = {
        scrollTop: root.scrollTop,
        scrollHeight: root.scrollHeight,
      };
      historyScrollLockRef.current = 'restore';
    }
    paging.loadOlderHistory();
  }, [paging]);

  const handleScrollNearTop = useCallback((isNearTop: boolean) => {
    setNearTop(isNearTop);
  }, []);

  const showLoadOlder =
    Boolean(paging?.hasMoreHistory) && nearTop && !paging?.loadingOlder;

  const listPrefix = useMemo(() => {
    if (!paging?.hasMoreHistory) return null;
    if (paging.loadingOlder) {
      return (
        <div className="flex justify-center py-3">
          <span className="text-[11px] text-muted-foreground">{t('enterprise.loading_older_loading')}</span>
        </div>
      );
    }
    if (!showLoadOlder) return null;
    return (
      <div className="flex justify-center py-2 sticky top-0 z-10 bg-gradient-to-b from-background via-background/95 to-transparent">
        <button
          type="button"
          className="rounded-full border border-border bg-background px-3 py-1 text-[11px] text-muted-foreground shadow-sm hover:text-foreground hover:bg-muted/40"
          onClick={handleLoadOlder}
        >
          {t('enterprise.loading_older')}
        </button>
      </div>
    );
  }, [paging?.hasMoreHistory, paging?.loadingOlder, showLoadOlder, handleLoadOlder, t]);

  useEffect(() => {
    if (!collab?.trackUnread || !rootRef.current) return;
    const root = getScrollContainer(rootRef.current) || rootRef.current;
    const dwellMs = 500;
    const pending = new Map<Element, ReturnType<typeof setTimeout>>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target;
          const prev = pending.get(el);
          if (prev) {
            clearTimeout(prev);
            pending.delete(el);
          }
          if (!entry.isIntersecting || entry.intersectionRatio < 0.55) continue;
          const id = (el as HTMLElement).dataset.messageId;
          if (!id) continue;
          pending.set(
            el,
            setTimeout(() => {
              pending.delete(el);
              collab.markMessageRead(id);
            }, dwellMs),
          );
        }
      },
      { root: root instanceof HTMLElement ? root : null, threshold: [0.55, 0.6, 0.75] },
    );
    const nodes = root.querySelectorAll('[data-message-id]');
    nodes.forEach((n) => observer.observe(n));
    return () => {
      observer.disconnect();
      for (const t of pending.values()) clearTimeout(t);
      pending.clear();
    };
  }, [messages, collab]);

  return (
    <div ref={rootRef} className="flex flex-1 min-h-0 flex-col overflow-hidden">
      <BaseMessageList
        {...props}
        messages={messages}
        shouldForceScrollOnMessage={shouldForceScroll}
        listPrefix={listPrefix}
        onScrollNearTop={handleScrollNearTop}
        historyScrollLockRef={historyScrollLockRef}
        // Document room already pages history via document-thread-sync; keep
        // the full list mountable so the prepend scroll-anchor logic works.
        virtualize={false}
      />
    </div>
  );
};

export default MessageListEnter;
