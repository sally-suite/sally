import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { DocumentPresenceEditor } from 'chat-list/utils/document-human-mention.enter';
import {
  messageMentionsUserEmail,
  shouldCountRoomUnreadMessage,
} from 'chat-list/utils/document-human-mention.enter';
import type { IChatMessage } from 'chat-list/types/message';
import {
  documentRoomUnreadStorageKey,
  loadDocumentRoomReadIds,
  saveDocumentRoomReadIds,
} from 'chat-list/utils/document-room-unread-storage.enter';
import { logDocRoom } from 'chat-list/utils/document-room-debug';

export type DocumentRoomMessageFilter = 'all' | 'mentions';

export type DocumentRoomCollabContextValue = {
  enabled: boolean;
  trackUnread: boolean;
  editors: DocumentPresenceEditor[];
  setEditors: (editors: DocumentPresenceEditor[]) => void;
  /** Offline collaborators available for @ (project members / share guests). */
  offlineMembers: DocumentPresenceEditor[];
  messageFilter: DocumentRoomMessageFilter;
  setMessageFilter: (f: DocumentRoomMessageFilter) => void;
  roomUnread: number;
  mentionUnread: number;
  isMessageUnread: (msgId: string) => boolean;
  isMessageMentionForMe: (msg: IChatMessage) => boolean;
  markMessageRead: (msgId: string) => void;
  markAllRead: () => void;
  noteThreadHydrated: (baselineMessageIds: string[]) => void;
  /** True after server thread history baseline is applied (or fallback timeout). */
  threadHydrated: boolean;
  trackMessagesForUnread: (messages: IChatMessage[]) => void;
  pendingReply: { messageId: string; authorLabel: string; text: string } | null;
  startReply: (payload: { messageId: string; authorLabel: string; text: string }) => void;
  clearReply: () => void;
  pendingComposerInsert: string | null;
  queueComposerInsert: (snippet: string) => void;
  consumeComposerInsert: () => string | null;
};

const DocumentRoomCollabContext = createContext<DocumentRoomCollabContextValue | null>(null);

export function DocumentRoomCollabProvider({
  projectId,
  filePath,
  browserSessionId,
  userEmail,
  onlineCount,
  presenceSessionCount = 0,
  chatMode,
  canChat,
  presenceEditors,
  offlineMembers: offlineMembersProp,
  children,
}: {
  projectId: number;
  filePath: string;
  browserSessionId: string;
  userEmail: string;
  onlineCount: number;
  presenceSessionCount?: number;
  chatMode: 'room' | 'solo' | null;
  canChat: boolean;
  presenceEditors?: DocumentPresenceEditor[];
  offlineMembers?: DocumentPresenceEditor[];
  children: React.ReactNode;
}) {
  const trackUnread = canChat && chatMode === 'room' && !!userEmail.trim();
  const enabled = trackUnread && (onlineCount > 1 || presenceSessionCount > 1);

  const storageKey = useMemo(
    () => documentRoomUnreadStorageKey(projectId, filePath, userEmail),
    [projectId, filePath, userEmail],
  );

  const [editors, setEditors] = useState<DocumentPresenceEditor[]>([]);
  useEffect(() => {
    if (presenceEditors) setEditors(presenceEditors);
  }, [presenceEditors]);

  const offlineMembers = useMemo(() => offlineMembersProp || [], [offlineMembersProp]);

  const [messageFilter, setMessageFilter] = useState<DocumentRoomMessageFilter>('all');
  const [readIds, setReadIds] = useState<Set<string>>(
    () => new Set(loadDocumentRoomReadIds(storageKey)),
  );
  const readIdsRef = useRef(readIds);
  readIdsRef.current = readIds;

  const hydratedRef = useRef(false);
  const [threadHydrated, setThreadHydrated] = useState(false);
  const [unreadIds, setUnreadIds] = useState<Set<string>>(() => new Set());
  const [mentionUnreadIds, setMentionUnreadIds] = useState<Set<string>>(() => new Set());
  const unreadIdsRef = useRef(unreadIds);
  unreadIdsRef.current = unreadIds;

  const mentionUnreadIdsRef = useRef(mentionUnreadIds);
  mentionUnreadIdsRef.current = mentionUnreadIds;

  const [pendingReply, setPendingReply] = useState<DocumentRoomCollabContextValue['pendingReply']>(
    null,
  );
  const [pendingComposerInsert, setPendingComposerInsert] = useState<string | null>(null);
  const pendingInsertRef = useRef<string | null>(null);

  const persistReadIds = useCallback(
    (next: Set<string>) => {
      saveDocumentRoomReadIds(storageKey, [...next]);
    },
    [storageKey],
  );

  const queueComposerInsert = useCallback((snippet: string) => {
    pendingInsertRef.current = snippet;
    setPendingComposerInsert(snippet);
  }, []);

  const consumeComposerInsert = useCallback(() => {
    const value = pendingInsertRef.current;
    pendingInsertRef.current = null;
    setPendingComposerInsert(null);
    return value;
  }, []);

  const isMessageMentionForMe = useCallback(
    (msg: IChatMessage) => messageMentionsUserEmail(msg, userEmail, editors),
    [userEmail, editors],
  );

  const markMessageRead = useCallback(
    (msgId: string) => {
      if (!msgId) return;
      setReadIds((prev) => {
        if (prev.has(msgId)) return prev;
        const next = new Set(prev);
        next.add(msgId);
        persistReadIds(next);
        return next;
      });
      setUnreadIds((prev) => {
        if (!prev.has(msgId)) return prev;
        const next = new Set(prev);
        next.delete(msgId);
        return next;
      });
      setMentionUnreadIds((prev) => {
        if (!prev.has(msgId)) return prev;
        const next = new Set(prev);
        next.delete(msgId);
        return next;
      });
    },
    [persistReadIds],
  );

  const markAllRead = useCallback(() => {
    setReadIds((prevRead) => {
      const merged = new Set(prevRead);
      unreadIdsRef.current.forEach((id) => merged.add(id));
      mentionUnreadIdsRef.current.forEach((id) => merged.add(id));
      persistReadIds(merged);
      return merged;
    });
    setUnreadIds(new Set());
    setMentionUnreadIds(new Set());
  }, [persistReadIds]);

  const noteThreadHydrated = useCallback(
    (baselineMessageIds: string[]) => {
      if (hydratedRef.current) return;
      hydratedRef.current = true;
      setThreadHydrated(true);
      setReadIds((prev) => {
        const next = new Set(prev);
        for (const id of baselineMessageIds) {
          if (id) next.add(id);
        }
        persistReadIds(next);
        return next;
      });
      logDocRoom('unread', 'thread hydrated', { baselineCount: baselineMessageIds.length });
    },
    [persistReadIds],
  );

  const trackMessagesForUnread = useCallback(
    (messages: IChatMessage[]) => {
      if (!trackUnread || !hydratedRef.current) return;

      const nextUnread = new Set(unreadIdsRef.current);
      const nextMention = new Set(mentionUnreadIdsRef.current);
      let added = 0;

      for (const msg of messages) {
        if (!msg._id) continue;
        if (readIdsRef.current.has(msg._id) || nextUnread.has(msg._id)) continue;
        if (!shouldCountRoomUnreadMessage(msg, browserSessionId, userEmail)) continue;
        nextUnread.add(msg._id);
        added += 1;
        if (isMessageMentionForMe(msg)) nextMention.add(msg._id);
      }

      if (added === 0) return;
      logDocRoom('unread', 'mark batch', { added });
      setUnreadIds(nextUnread);
      setMentionUnreadIds(nextMention);
    },
    [trackUnread, browserSessionId, userEmail, isMessageMentionForMe],
  );

  const isMessageUnread = useCallback((msgId: string) => unreadIds.has(msgId), [unreadIds]);

  const value = useMemo<DocumentRoomCollabContextValue>(
    () => ({
      enabled,
      trackUnread,
      editors,
      setEditors,
      offlineMembers,
      messageFilter,
      setMessageFilter,
      roomUnread: unreadIds.size,
      mentionUnread: mentionUnreadIds.size,
      isMessageUnread,
      isMessageMentionForMe,
      markMessageRead,
      markAllRead,
      noteThreadHydrated,
      threadHydrated,
      trackMessagesForUnread,
      pendingReply,
      startReply: setPendingReply,
      clearReply: () => setPendingReply(null),
      pendingComposerInsert,
      queueComposerInsert,
      consumeComposerInsert,
    }),
    [
      enabled,
      trackUnread,
      editors,
      offlineMembers,
      messageFilter,
      unreadIds,
      mentionUnreadIds,
      isMessageUnread,
      isMessageMentionForMe,
      markMessageRead,
      markAllRead,
      noteThreadHydrated,
      threadHydrated,
      trackMessagesForUnread,
      pendingReply,
      pendingComposerInsert,
      queueComposerInsert,
      consumeComposerInsert,
    ],
  );

  return (
    <DocumentRoomCollabContext.Provider value={value}>{children}</DocumentRoomCollabContext.Provider>
  );
}

export function useDocumentRoomCollab(): DocumentRoomCollabContextValue | null {
  return useContext(DocumentRoomCollabContext);
}
