import React, { useContext, useEffect, useRef } from 'react';
import api from '@api/index';
import useChatState from 'chat-list/hook/useChatState';
import { UserContext } from 'chat-list/store/userContext';
import {
  applyDocumentThreadAuthor,
  isLocalDocumentThreadMessage,
} from 'chat-list/utils/document-message-author';
import { getToken } from 'chat-list/local/local';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import { IChatMessage } from 'chat-list/types/message';
import { getDocumentSession, patchDocumentSession } from 'chat-list/utils/document-session';
import { buildChatMessage } from 'chat-list/utils';
import { DOCUMENT_AGENT_ACTION } from 'chat-list/plugins/document-agent/constants';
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
  browserSessionId: string;
}

/**
 * P2: Sync document workspace chat across tabs via server thread + SSE.
 * Mount inside document page ChatProvider.
 */
const DocumentThreadSync: React.FC<DocumentThreadSyncProps> = ({
  projectId,
  filePath,
  browserSessionId,
}) => {
  const { user } = useContext(UserContext);
  const authorEmail = user?.email?.trim() || '';
  const { messages, appendMsg, prependMsgs, updateMsg, typing } = useChatState();
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  /** Last payload fingerprint successfully accepted by server (per message id). */
  const syncedFingerprintRef = useRef<Map<string, string>>(new Map());
  const postingRef = useRef<Set<string>>(new Set());
  const debounceTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const postMessageUpsert = (payload: IChatMessage, fingerprint: string) => {
    const id = payload._id;
    if (!id) return;
    postingRef.current.add(id);
    const shareToken = getDocumentSession()?.shareToken;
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
    if (!projectId || !filePath) return;
    let cancelled = false;
    (async () => {
      try {
        const shareToken = getDocumentSession()?.shareToken;
        const res = (await api.documentThreadMessages({
          projectId,
          filePath,
          sinceSeq: 0,
          ...(shareToken ? { shareToken } : {}),
        })) as {
          messages?: {
            message?: IChatMessage;
            seq?: number;
            browserSessionId?: string;
            authorEmail?: string;
          }[];
        };
        if (cancelled) return;
        const rows = [...(res?.messages || [])].sort(
          (a, b) => (a.seq ?? 0) - (b.seq ?? 0),
        );
        const loaded: IChatMessage[] = [];
        for (const row of rows) {
          const raw = row.message as IChatMessage;
          if (!shouldSyncMessage(raw)) continue;
          const msg = normalizeDocumentThreadMessage(raw);
          if (!shouldSyncMessage(msg)) continue;
          loaded.push(
            stampMessage(msg, row.browserSessionId || browserSessionId, row.authorEmail),
          );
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
      } catch (e) {
        console.warn('[document-thread] load history failed', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, filePath, browserSessionId, prependMsgs]);

  // Push shareable messages only (user + final assistant per turn; no tools/thinking)
  useEffect(() => {
    if (!projectId || !filePath) return;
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
      updateMsg(msg._id, stamped);
    } else {
      appendMsg(stamped);
    }
    syncedFingerprintRef.current.set(msg._id, fp);
  };

  // SSE: inbound messages + agent.start
  useEffect(() => {
    if (!projectId || !filePath) return;
    const ctx = { projectId, filePath, browserSessionId };

    let source: EventSource | null = null;
    let disposed = false;

    (async () => {
      const token = await getToken();
      if (disposed) return;
      const origin = SHEET_CHAT_SITE || window.location.origin;
      const shareToken = getDocumentSession()?.shareToken;
      const qs = new URLSearchParams({
        projectId: String(ctx.projectId),
        filePath: ctx.filePath,
      });
      if (token) qs.set('token', token);
      if (shareToken) qs.set('shareToken', shareToken);
      const url = `${origin}/api/document/thread/events?${qs.toString()}`;
      source = new EventSource(url);

      source.addEventListener('thread.message', (ev: MessageEvent) => {
        try {
          const row = JSON.parse(ev.data) as {
            browserSessionId?: string;
            authorEmail?: string;
            message?: IChatMessage;
          };
          const raw = row.message as IChatMessage | undefined;
          if (!raw?._id) return;
          if (row.browserSessionId === ctx.browserSessionId) return;
          applyRemoteMessage(raw, row.browserSessionId || '', row.authorEmail);
        } catch (e) {
          console.warn('[document-thread] SSE message parse failed', e);
        }
      });

      source.addEventListener('agent.start', (ev: MessageEvent) => {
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
          const who = data.executorEmail || 'Another user';
          appendMsg({
            ...buildChatMessage(
              `${who} started @${DOCUMENT_AGENT_ACTION} on this document. Chat is shared; document edits sync via OnlyOffice.`,
              'text',
              'assistant',
            ),
            _id: noticeId,
          });
        } catch {
          // ignore
        }
      });

      source.onerror = () => {
        // EventSource auto-reconnects
      };
    })();

    return () => {
      disposed = true;
      source?.close();
    };
  }, [projectId, filePath, browserSessionId, appendMsg, updateMsg]);

  return null;
};

export default DocumentThreadSync;
