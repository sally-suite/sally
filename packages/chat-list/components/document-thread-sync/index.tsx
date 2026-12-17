import React, { useContext, useEffect, useRef, useCallback } from 'react';
import api from '@api/index';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { useActiveRunStatus } from 'chat-list/store/chat-core/run-store';
import { UserContext } from 'chat-list/store/userContext';
import {
  applyDocumentThreadAuthor,
  isLocalDocumentThreadMessage,
} from 'chat-list/utils/document-message-author';
import { getToken } from 'chat-list/local/local';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import { IChatMessage } from 'chat-list/types/message';
import { getDocumentSession, patchDocumentSession } from 'chat-list/utils/document-session';
import { openReconnectingEventSource } from 'chat-list/utils/reconnecting-event-source';
import { buildChatMessage } from 'chat-list/utils';
import { buildDocumentAgentStartNoticeText } from 'chat-list/utils/document-room-system-message';
import { logDocRoom } from 'chat-list/utils/document-room-debug';
import {
  documentThreadMessageFingerprint,
  enumerateDocumentThreadShareTargets,
  normalizeDocumentThreadMessage,
  sanitizeMessageForDocumentThread,
} from 'chat-list/utils/document-thread-message';

const SYNC_DEBOUNCE_MS = 400;

function shouldSyncMessage(msg: IChatMessage): boolean {
  if (!msg._id) return false;
  if (msg.type === 'typing') return false;
  if (msg._id === '_TYPING_') return false;
  return true;
}

function stampMessage(
  msg: IChatMessage,
  browserSessionId: string,
  authorEmail?: string,
): IChatMessage {
  return applyDocumentThreadAuthor(msg, authorEmail, browserSessionId);
}

export interface DocumentThreadSyncProps {
  projectId: number;
  filePath: string;
  /** Share link token (guest / mixed owner+link flows). Prefer over session store for SSE URL. */
  shareToken?: string;
  browserSessionId: string;
  /** Called once after server thread history is merged (ids only — not live SSE). */
  onThreadHistoryReady?: (baselineMessageIds: string[]) => void;
  /**
   * When set, load only the latest N persisted messages (pagination).
   * Older pages via `onPagingChange` → `loadOlderHistory`.
   */
  initialHistoryTail?: number;
  olderPageSize?: number;
  onPagingChange?: (paging: {
    hasMoreHistory: boolean;
    loadingOlder: boolean;
    loadOlderHistory: () => void;
  } | null) => void;
}

/**
 * P2: Sync document workspace chat across tabs via server thread + SSE.
 * Mount inside document page ChatProvider.
 */
const DocumentThreadSync: React.FC<DocumentThreadSyncProps> = ({
  projectId,
  filePath,
  shareToken: shareTokenProp,
  browserSessionId,
  onThreadHistoryReady,
  initialHistoryTail,
  olderPageSize = 50,
  onPagingChange,
}) => {
  const { user } = useContext(UserContext);
  const authorEmail = user?.email?.trim() || '';
  const resolveShareToken = useCallback(
    () => shareTokenProp || getDocumentSession()?.shareToken,
    [shareTokenProp],
  );
  const messages = useSessionStore((s) => s.messages);
  const appendMsg = useSessionStore((s) => s.appendMsg);
  const prependMsgs = useSessionStore((s) => s.prependMsgs);
  const updateMsg = useSessionStore((s) => s.updateMsg);
  const { typing } = useActiveRunStatus();
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  /** Last payload fingerprint successfully accepted by server (per message id). */
  const syncedFingerprintRef = useRef<Map<string, string>>(new Map());
  const postingRef = useRef<Set<string>>(new Set());
  const debounceTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const oldestLoadedSeqRef = useRef<number | null>(null);
  const hasMoreHistoryRef = useRef(false);
  const loadingOlderRef = useRef(false);
  const historyReadyRef = useRef(false);

  const notifyPaging = useCallback(() => {
    if (!onPagingChange || !initialHistoryTail) {
      onPagingChange?.(null);
      return;
    }
    onPagingChange({
      hasMoreHistory: hasMoreHistoryRef.current,
      loadingOlder: loadingOlderRef.current,
      loadOlderHistory: () => {
        void loadOlderHistoryRef.current?.();
      },
    });
  }, [onPagingChange, initialHistoryTail]);

  const loadOlderHistoryRef = useRef<(() => Promise<void>) | null>(null);

  const mergeLoadedRows = useCallback(
    (
      rows: {
        message?: IChatMessage;
        seq?: number;
        browserSessionId?: string;
        authorEmail?: string;
      }[],
      markHistoryReady: boolean,
    ) => {
      const sorted = [...rows].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
      const loaded: IChatMessage[] = [];
      for (const row of sorted) {
        const raw = row.message as IChatMessage;
        if (!shouldSyncMessage(raw)) continue;
        const msg = normalizeDocumentThreadMessage(raw);
        if (!shouldSyncMessage(msg)) continue;
        loaded.push(
          stampMessage(msg, row.browserSessionId || browserSessionId, row.authorEmail),
        );
        if (row.seq != null) {
          const seq = row.seq;
          oldestLoadedSeqRef.current =
            oldestLoadedSeqRef.current == null
              ? seq
              : Math.min(oldestLoadedSeqRef.current, seq);
        }
      }
      const toPrepend: IChatMessage[] = [];
      for (const msg of enumerateDocumentThreadShareTargets(loaded, false)) {
        if (syncedFingerprintRef.current.has(msg._id)) continue;
        syncedFingerprintRef.current.set(
          msg._id,
          documentThreadMessageFingerprint(msg) || `loaded:${msg._id}`,
        );
        toPrepend.push(msg);
      }
      if (toPrepend.length > 0) {
        prependMsgs(toPrepend);
      }
      if (markHistoryReady && !historyReadyRef.current) {
        historyReadyRef.current = true;
        const baselineIds = loaded.map((m) => m._id).filter((id): id is string => Boolean(id));
        onThreadHistoryReady?.(baselineIds);
        logDocRoom('thread', 'history ready', { baselineCount: baselineIds.length });
      }
      return toPrepend.length;
    },
    [browserSessionId, onThreadHistoryReady, prependMsgs],
  );

  const postMessageUpsert = (payload: IChatMessage, fingerprint: string) => {
    const id = payload._id;
    if (!id) return;
    postingRef.current.add(id);
    const shareToken = resolveShareToken();
    void api
      .documentThreadMessage({
        projectId,
        filePath,
        browserSessionId: browserSessionId,
        message: payload as unknown as Record<string, unknown>,
        ...(shareToken ? { shareToken } : {}),
      })
      .then(() => {
        syncedFingerprintRef.current.set(id, fingerprint);
      })
      .catch((e) => {
        console.warn('[document-thread] post message failed', e);
        syncedFingerprintRef.current.delete(id);
      })
      .finally(() => {
        postingRef.current.delete(id);
      });
  };

  const scheduleUpsert = (msg: IChatMessage, fingerprint: string) => {
    const id = msg._id;
    if (!id) return;
    const delay = msg.role === 'user' ? 0 : SYNC_DEBOUNCE_MS;
    const prev = debounceTimersRef.current.get(id);
    if (prev) clearTimeout(prev);
    const timer = setTimeout(() => {
      debounceTimersRef.current.delete(id);
      if (postingRef.current.has(id)) return;
      const stamped = stampMessage(msg, browserSessionId, authorEmail);
      const payload = sanitizeMessageForDocumentThread(stamped);
      if (!payload) return;
      const fp = documentThreadMessageFingerprint(stamped);
      if (!fp || syncedFingerprintRef.current.get(id) === fp) return;
      postMessageUpsert(payload, fp);
    }, delay);
    debounceTimersRef.current.set(id, timer);
  };

  // Load history once per document
  useEffect(() => {
    if (!Number.isFinite(projectId) || projectId < 0 || !filePath) return;
    let cancelled = false;
    oldestLoadedSeqRef.current = null;
    hasMoreHistoryRef.current = false;
    historyReadyRef.current = false;

    loadOlderHistoryRef.current = async () => {
      if (loadingOlderRef.current || !hasMoreHistoryRef.current) return;
      if (oldestLoadedSeqRef.current == null) return;
      loadingOlderRef.current = true;
      notifyPaging();
      try {
        const shareToken = resolveShareToken();
        const res = (await api.documentThreadMessages({
          projectId,
          filePath,
          beforeSeq: oldestLoadedSeqRef.current,
          limit: olderPageSize,
          ...(shareToken ? { shareToken } : {}),
        })) as {
          messages?: {
            message?: IChatMessage;
            seq?: number;
            browserSessionId?: string;
            authorEmail?: string;
          }[];
          hasMore?: boolean;
        };
        if (cancelled) return;
        hasMoreHistoryRef.current = Boolean(res?.hasMore);
        mergeLoadedRows(res?.messages || [], false);
      } catch (e) {
        console.warn('[document-thread] load older failed', e);
      } finally {
        loadingOlderRef.current = false;
        notifyPaging();
      }
    };

    (async () => {
      try {
        const shareToken = resolveShareToken();
        const query = initialHistoryTail
          ? { projectId, filePath, tail: initialHistoryTail, ...(shareToken ? { shareToken } : {}) }
          : {
              projectId,
              filePath,
              sinceSeq: 0,
              ...(shareToken ? { shareToken } : {}),
            };
        const res = (await api.documentThreadMessages(query)) as {
          messages?: {
            message?: IChatMessage;
            seq?: number;
            browserSessionId?: string;
            authorEmail?: string;
          }[];
          hasMore?: boolean;
        };
        if (cancelled) return;
        hasMoreHistoryRef.current = initialHistoryTail ? Boolean(res?.hasMore) : false;
        mergeLoadedRows(res?.messages || [], true);
        notifyPaging();
      } catch (e) {
        console.warn('[document-thread] load history failed', e);
        if (!cancelled) {
          historyReadyRef.current = true;
          onThreadHistoryReady?.([]);
        }
        notifyPaging();
      }
    })();

    return () => {
      cancelled = true;
      loadOlderHistoryRef.current = null;
      onPagingChange?.(null);
    };
  }, [
    projectId,
    filePath,
    browserSessionId,
    initialHistoryTail,
    olderPageSize,
    mergeLoadedRows,
    notifyPaging,
    onThreadHistoryReady,
    onPagingChange,
  ]);

  // Push shareable messages only (user + final assistant per turn; no tools/thinking)
  useEffect(() => {
    if (!Number.isFinite(projectId) || projectId < 0 || !filePath) return;
    const targets = enumerateDocumentThreadShareTargets(messages, !!typing);
    for (const msg of targets) {
      if (!shouldSyncMessage(msg)) continue;
      if (!isLocalDocumentThreadMessage(msg, browserSessionId)) continue;
      const stamped = stampMessage(msg, browserSessionId, authorEmail);
      const fingerprint = documentThreadMessageFingerprint(stamped);
      if (!fingerprint) continue;
      if (syncedFingerprintRef.current.get(msg._id) === fingerprint) continue;
      scheduleUpsert(msg, fingerprint);
    }
  }, [messages, typing, projectId, filePath, browserSessionId, authorEmail]);

  useEffect(() => {
    return () => {
      for (const t of debounceTimersRef.current.values()) {
        clearTimeout(t);
      }
      debounceTimersRef.current.clear();
    };
  }, []);

  const applyRemoteMessage = (
    raw: IChatMessage,
    originSessionId: string,
    rowAuthorEmail?: string,
  ) => {
    const msg = normalizeDocumentThreadMessage(raw);
    if (!shouldSyncMessage(msg)) return;
    if (!sanitizeMessageForDocumentThread(msg)) return;
    const stamped = stampMessage(msg, originSessionId, rowAuthorEmail);
    const fp = documentThreadMessageFingerprint(stamped) || `remote:${msg._id}`;
    const local = messagesRef.current.find((m) => m._id === msg._id);
    if (local) {
      logDocRoom('thread','applyRemote update', {
        msgId: msg._id,
        originSessionId,
        authorEmail: rowAuthorEmail,
      });
      updateMsg(msg._id, stamped);
    } else {
      logDocRoom('thread','applyRemote append', {
        msgId: msg._id,
        role: msg.role,
        originSessionId,
        authorEmail: rowAuthorEmail,
        preview: String(msg.text || msg.content || '').slice(0, 80),
      });
      appendMsg(stamped);
    }
    syncedFingerprintRef.current.set(msg._id, fp);
  };

  // SSE: inbound messages + agent.start
  useEffect(() => {
    if (!Number.isFinite(projectId) || projectId < 0 || !filePath) return;
    const ctx = { projectId, filePath, browserSessionId };

    const stream = openReconnectingEventSource({
      buildUrl: async () => {
        const token = await getToken();
        const origin = SHEET_CHAT_SITE || window.location.origin;
        const shareToken = resolveShareToken();
        const qs = new URLSearchParams({
          projectId: String(ctx.projectId),
          filePath: ctx.filePath,
        });
        if (token) qs.set('token', token);
        if (shareToken) qs.set('shareToken', shareToken);
        logDocRoom('thread','SSE connect', {
          projectId: ctx.projectId,
          filePath: ctx.filePath,
          localSessionId: ctx.browserSessionId,
          hasToken: Boolean(token),
          hasShareToken: Boolean(shareToken),
        });
        return `${origin}/api/document/thread/events?${qs.toString()}`;
      },
      onOpen: () => {
        logDocRoom('thread','SSE open');
      },
      onRetry: ({ delayMs }) => {
        logDocRoom('thread','SSE reconnect scheduled', { delayMs });
      },
      events: {
        'thread.message': (ev: MessageEvent) => {
        try {
          const row = JSON.parse(ev.data) as {
            browserSessionId?: string;
            authorEmail?: string;
            message?: IChatMessage;
          };
          const raw = row.message as IChatMessage | undefined;
          if (!raw?._id) {
            logDocRoom('thread','SSE thread.message ignored (no _id)', { row });
            return;
          }
          if (row.browserSessionId === ctx.browserSessionId) {
            logDocRoom('thread','SSE thread.message skipped (same tab)', {
              msgId: raw._id,
              sessionId: row.browserSessionId,
            });
            return;
          }
          logDocRoom('thread','SSE thread.message', {
            msgId: raw._id,
            fromSession: row.browserSessionId,
            authorEmail: row.authorEmail,
          });
          applyRemoteMessage(raw, row.browserSessionId || '', row.authorEmail);
        } catch (e) {
          console.warn('[document-thread] SSE message parse failed', e);
        }
        },

        'agent.start': (ev: MessageEvent) => {
        try {
          const data = JSON.parse(ev.data) as {
            executorSessionId?: string;
            executorEmail?: string;
            messageId?: string;
          };
          if (data.executorSessionId) {
            patchDocumentSession({
              remoteAgentExecutorSessionId: data.executorSessionId,
            });
          }
          if (data.executorSessionId === ctx.browserSessionId) return;
          const noticeId = `doc-agent-start-${data.messageId || data.executorSessionId || ''}`;
          if (!noticeId || syncedFingerprintRef.current.has(noticeId)) return;
          syncedFingerprintRef.current.set(noticeId, `notice:${noticeId}`);
          const who = data.executorEmail || '';
          appendMsg({
            ...buildChatMessage(
              buildDocumentAgentStartNoticeText(who),
              'text',
              'assistant',
            ),
            _id: noticeId,
          });
        } catch {
          // ignore
        }
        },
      },
    });

    return () => stream.close();
  }, [projectId, filePath, shareTokenProp, browserSessionId, appendMsg, updateMsg]);

  return null;
};

export default DocumentThreadSync;
