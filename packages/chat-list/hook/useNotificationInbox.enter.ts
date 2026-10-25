import { useCallback, useEffect, useState } from 'react';
import api from '@api/index';
import {
  emitNotificationInboxChanged,
  NOTIFICATION_INBOX_CHANGED,
} from 'chat-list/utils/notification-inbox.enter';

export type NotificationInboxItem = {
  id: number;
  type: string;
  createdAt: string;
  projectId: number | null;
  projectName: string | null;
  title: string;
  summary: string;
  actorEmail: string | null;
  message: string | null;
  actionRequired: boolean;
  actionStatus: string;
  read: boolean;
  payload: Record<string, unknown>;
};

export type NotificationInboxSummary = {
  actionableCount: number;
  unreadCount: number;
};

type InboxResponse = {
  items: NotificationInboxItem[];
  total: number;
  actionableCount: number;
  unreadCount: number;
};

export function useNotificationInbox(options?: {
  /** When set, pending-count uses project + type filters (e.g. document edit page). */
  projectId?: number;
  type?: string;
  pollMs?: number;
  enabled?: boolean;
}) {
  const enabled = options?.enabled !== false;
  const pollMs = options?.pollMs ?? 30_000;
  const [summary, setSummary] = useState<NotificationInboxSummary>({
    actionableCount: 0,
    unreadCount: 0,
  });

  const refreshSummary = useCallback(async () => {
    if (!enabled) return;
    try {
      if (options?.projectId != null && options?.type) {
        const data = (await api.notificationPendingCount({
          projectId: options.projectId,
          type: options.type,
        })) as { count?: number };
        const count = typeof data?.count === 'number' ? data.count : 0;
        setSummary((s) => ({ ...s, actionableCount: count }));
        return;
      }
      const data = (await api.notificationInbox({
        filter: 'pending',
        limit: 1,
      })) as InboxResponse;
      setSummary({
        actionableCount: data?.actionableCount ?? 0,
        unreadCount: data?.unreadCount ?? 0,
      });
    } catch {
      // ignore
    }
  }, [enabled, options?.projectId, options?.type]);

  const loadInbox = useCallback(
    async (filter: 'pending' | 'all', limit = 50, offset = 0) => {
      const data = (await api.notificationInbox({
        filter,
        limit,
        offset,
      })) as InboxResponse;
      setSummary({
        actionableCount: data?.actionableCount ?? 0,
        unreadCount: data?.unreadCount ?? 0,
      });
      return data;
    },
    [],
  );

  const markRead = useCallback(async (id: number) => {
    await api.notificationMarkRead({ id });
    emitNotificationInboxChanged();
  }, []);

  const markAllRead = useCallback(async () => {
    await api.notificationMarkAllRead({});
    emitNotificationInboxChanged();
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refreshSummary();
    const timer = window.setInterval(() => void refreshSummary(), pollMs);
    const onChange = () => void refreshSummary();
    window.addEventListener(NOTIFICATION_INBOX_CHANGED, onChange);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(NOTIFICATION_INBOX_CHANGED, onChange);
    };
  }, [enabled, refreshSummary, pollMs]);

  return {
    summary,
    refreshSummary,
    loadInbox,
    markRead,
    markAllRead,
  };
}
