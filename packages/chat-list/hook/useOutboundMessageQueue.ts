import { useCallback, useEffect, useRef, useState } from 'react';
import { IChatMessage } from 'chat-list/types/message';
import { IChatStatus } from 'chat-list/types/plugin';
import { RunPublishIntent, UserTurnResult } from 'chat-list/service/dispatch-user-message';
import { uuid } from 'chat-list/utils';

export type OutboundQueueItemStatus = 'pending' | 'running';

export type OutboundQueueItem = {
  id: string;
  message: IChatMessage;
  status: OutboundQueueItemStatus;
  createdAt: number;
  /** Message already appended to the chat list (avoid duplicate append on Stop/retry). */
  shownInChat?: boolean;
  /** Run interrupted by Stop */
  interrupted?: boolean;
};

type UseOutboundMessageQueueOptions = {
  runUserTurn: (
    message: IChatMessage,
    intent: RunPublishIntent,
    helpers: { isDispatchPaused: () => boolean }
  ) => Promise<UserTurnResult>;
  /** Append to the message list before the message is sent to the agent (not while queued). */
  onBeforePublish?: (message: IChatMessage) => void | Promise<void>;
  status: IChatStatus;
  typing: boolean;
};

function previewText(message: IChatMessage): string {
  if (typeof message.content === 'string' && message.content) {
    return message.content;
  }
  if (typeof message.text === 'string' && message.text) {
    return message.text;
  }
  return '(message)';
}

export function getOutboundQueuePreview(message: IChatMessage): string {
  const text = previewText(message);
  return text.length > 120 ? `${text.slice(0, 120)}…` : text;
}

/** Hide the panel for a single in-flight item (not stopped) to avoid disturbing normal chat. */
export function shouldShowOutboundQueuePanel(
  items: OutboundQueueItem[],
  outboundDispatchPaused: boolean
): boolean {
  if (items.length === 0) {
    return false;
  }
  if (outboundDispatchPaused) {
    return true;
  }
  if (items.length > 1) {
    return true;
  }
  const only = items[0];
  if (only.status === 'running') {
    return false;
  }
  return only.status === 'pending';
}

export function useOutboundMessageQueue({
  runUserTurn,
  onBeforePublish,
  status,
  typing,
}: UseOutboundMessageQueueOptions) {
  const onBeforePublishRef = useRef(onBeforePublish);
  onBeforePublishRef.current = onBeforePublish;
  const runUserTurnRef = useRef(runUserTurn);
  runUserTurnRef.current = runUserTurn;
  const queueRef = useRef<OutboundQueueItem[]>([]);
  const [outboundQueue, setOutboundQueue] = useState<OutboundQueueItem[]>([]);
  const dispatchPausedRef = useRef(false);
  const [outboundDispatchPaused, setOutboundDispatchPaused] = useState(false);
  const runningIdRef = useRef<string | null>(null);
  const drainingRef = useRef(false);
  const statusRef = useRef(status);
  const typingRef = useRef(typing);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    typingRef.current = typing;
  }, [typing]);

  const syncQueue = useCallback((next: OutboundQueueItem[]) => {
    queueRef.current = next;
    setOutboundQueue(next);
  }, []);

  const keepInterruptedInQueue = useCallback(
    (queueId: string, message: IChatMessage) => {
      const list = queueRef.current;
      const existing = list.find((item) => item.id === queueId);
      if (existing) {
        syncQueue(
          list.map((item) =>
            item.id === queueId
              ? { ...item, status: 'pending', interrupted: true }
              : item
          )
        );
        return;
      }
      syncQueue([
        ...list,
        {
          id: queueId,
          message,
          status: 'pending',
          interrupted: true,
          shownInChat: true,
          createdAt: Date.now(),
        },
      ]);
    },
    [syncQueue]
  );

  const runPublish = useCallback(
    async (message: IChatMessage, queueId: string, intent: RunPublishIntent = 'drain') => {
      runningIdRef.current = queueId;
      syncQueue(
        queueRef.current.map((item) =>
          item.id === queueId
            ? { ...item, status: 'running', interrupted: false }
            : item
        )
      );
      let turnResult: UserTurnResult = 'cancelled';
      try {
        const current = queueRef.current.find((item) => item.id === queueId);
        if (!current?.shownInChat) {
          await onBeforePublishRef.current?.(message);
          syncQueue(
            queueRef.current.map((item) =>
              item.id === queueId ? { ...item, shownInChat: true } : item
            )
          );
        }
        turnResult = await runUserTurnRef.current(message, intent, {
          isDispatchPaused: () => dispatchPausedRef.current,
        });
      } finally {
        runningIdRef.current = null;
        if (turnResult === 'completed' || turnResult === 'muted') {
          syncQueue(queueRef.current.filter((item) => item.id !== queueId));
        } else {
          keepInterruptedInQueue(queueId, message);
        }
      }
    },
    [keepInterruptedInQueue, syncQueue]
  );

  const drainNext = useCallback(async () => {
    if (dispatchPausedRef.current || drainingRef.current) {
      return;
    }
    if (statusRef.current !== 'done' || typingRef.current || runningIdRef.current) {
      return;
    }
    const next = queueRef.current.find((item) => item.status === 'pending');
    if (!next) {
      return;
    }
    drainingRef.current = true;
    try {
      await runPublish(next.message, next.id);
    } finally {
      drainingRef.current = false;
      if (!dispatchPausedRef.current) {
        await drainNext();
      }
    }
  }, [runPublish]);

  const enqueue = useCallback(
    (message: IChatMessage) => {
      const id = message._id || uuid();
      const item: OutboundQueueItem = {
        id,
        message: { ...message, _id: id },
        status: 'pending',
        createdAt: Date.now(),
      };
      syncQueue([...queueRef.current, item]);
      return id;
    },
    [syncQueue]
  );

  const dispatch = useCallback(
    async (message: IChatMessage) => {
      enqueue(message);
      // A manual user send always resumes the pipeline. stopAgent() pauses
      // dispatch (project switch / stop button); without this, messages
      // would be parked in the queue forever with no feedback.
      dispatchPausedRef.current = false;
      setOutboundDispatchPaused(false);
      await drainNext();
    },
    [drainNext, enqueue]
  );

  const executeOutboundMessage = useCallback(
    async (queueId: string) => {
      if (runningIdRef.current || drainingRef.current) {
        return;
      }
      if (statusRef.current !== 'done' || typingRef.current) {
        return;
      }
      const item = queueRef.current.find(
        (entry) => entry.id === queueId && entry.status === 'pending'
      );
      if (!item) {
        return;
      }
      drainingRef.current = true;
      try {
        await runPublish(item.message, item.id, 'manual');
      } finally {
        drainingRef.current = false;
      }
    },
    [runPublish]
  );

  const removeOutboundMessage = useCallback(
    (queueId: string) => {
      if (runningIdRef.current === queueId) {
        return;
      }
      syncQueue(queueRef.current.filter((item) => item.id !== queueId));
    },
    [syncQueue]
  );

  const resumeDispatch = useCallback(async () => {
    dispatchPausedRef.current = false;
    setOutboundDispatchPaused(false);
    await drainNext();
  }, [drainNext]);

  const pauseDispatch = useCallback(() => {
    dispatchPausedRef.current = true;
    setOutboundDispatchPaused(true);
    syncQueue(
      queueRef.current.map((item) =>
        item.status === 'running'
          ? { ...item, status: 'pending', interrupted: true }
          : item
      )
    );
    runningIdRef.current = null;
    drainingRef.current = false;
  }, [syncQueue]);

  const clearOutboundQueue = useCallback(() => {
    dispatchPausedRef.current = false;
    setOutboundDispatchPaused(false);
    runningIdRef.current = null;
    drainingRef.current = false;
    syncQueue([]);
  }, [syncQueue]);

  useEffect(() => {
    if (dispatchPausedRef.current) {
      return;
    }
    if (status === 'done' && !typing) {
      drainNext();
    }
  }, [status, typing, drainNext]);

  return {
    outboundQueue,
    outboundDispatchPaused,
    dispatch,
    executeOutboundMessage,
    removeOutboundMessage,
    pauseDispatch,
    resumeDispatch,
    clearOutboundQueue,
  };
}
