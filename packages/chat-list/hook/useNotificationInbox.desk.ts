import { useCallback, useEffect, useState } from 'react';
import api from '@api/index';
import {
  emitNotificationInboxChanged,
  NOTIFICATION_INBOX_CHANGED,
} from 'chat-list/utils/notification-inbox';
import { getRemoteSources } from 'chat-list/local/remote';
import {
  getScopeForSource,
  type BackendScope,
} from 'chat-list/service/backend-scope';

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
  /** Enterprise source the item came from (desk multi-source aggregation). */
  sourceId?: string;
  sourceLabel?: string;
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

/** Currently connected enterprise servers (active, with a baseUrl). */
export function getActiveEnterpriseSources(): Array<{
  id: string;
  label: string;
  baseUrl: string;
}> {
  return getRemoteSources()
    .filter((s) => s.kind === 'enterprise' && s.status === 'active' && s.baseUrl)
    .map((s) => ({ id: s.id, label: s.label, baseUrl: s.baseUrl }));
}

/** Per-request scope for one enterprise source; null when not connected. */
export function scopeForSource(sourceId: string | undefined | null): BackendScope | null {
  if (!sourceId) return null;
  return getScopeForSource(sourceId);
}

const EMPTY_SUMMARY: NotificationInboxSummary = { actionableCount: 0, unreadCount: 0 };

export function useNotificationInbox(options?: {
  pollMs?: number;
  enabled?: boolean;
}) {
  const enabled = options?.enabled !== false;
  const pollMs = options?.pollMs ?? 30_000;
  const [summary, setSummary] = useState<NotificationInboxSummary>(EMPTY_SUMMARY);

  const refreshSummary = useCallback(async () => {
    if (!enabled) return;
    const sources = getActiveEnterpriseSources();
    if (sources.length === 0) {
      setSummary(EMPTY_SUMMARY);
      return;
    }
    const results = await Promise.allSettled(
      sources.map(async (source) => {
        const scope = scopeForSource(source.id);
        if (!scope) return EMPTY_SUMMARY;
        const data = (await api.notificationInbox(
          { filter: 'pending', limit: 1 },
          { useScope: scope },
        )) as InboxResponse;
        return {
          actionableCount: data?.actionableCount ?? 0,
          unreadCount: data?.unreadCount ?? 0,
        };
      }),
    );
    let actionableCount = 0;
    let unreadCount = 0;
    for (const r of results) {
      if (r.status === 'fulfilled' && r.value) {
        actionableCount += r.value.actionableCount;
        unreadCount += r.value.unreadCount;
      }
    }
    setSummary({ actionableCount, unreadCount });
  }, [enabled]);

  const loadInbox = useCallback(
    async (filter: 'pending' | 'all', limit = 50, offset = 0) => {
      const sources = getActiveEnterpriseSources();
      const results = await Promise.allSettled(
        sources.map(async (source) => {
          const scope = scopeForSource(source.id);
          if (!scope) return null;
          const data = (await api.notificationInbox(
            { filter, limit, offset },
            { useScope: scope },
          )) as InboxResponse;
          return { source, data };
        }),
      );
      const items: NotificationInboxItem[] = [];
      let total = 0;
      let actionableCount = 0;
      let unreadCount = 0;
      for (const r of results) {
        if (r.status !== 'fulfilled' || !r.value) continue;
        const { source, data } = r.value;
        total += data?.total ?? 0;
        actionableCount += data?.actionableCount ?? 0;
        unreadCount += data?.unreadCount ?? 0;
        for (const item of data?.items ?? []) {
          items.push({ ...item, sourceId: source.id, sourceLabel: source.label });
        }
      }
      items.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      setSummary({ actionableCount, unreadCount });
      return { items, total, actionableCount, unreadCount };
    },
    [],
  );

  const markRead = useCallback(async (id: number, sourceId?: string) => {
    const scope = scopeForSource(sourceId);
    if (!scope) return;
    await api.notificationMarkRead({ id }, { useScope: scope });
    emitNotificationInboxChanged();
  }, []);

  const markAllRead = useCallback(async (sourceIds?: string[]) => {
    const ids = sourceIds?.length
      ? sourceIds
      : getActiveEnterpriseSources().map((s) => s.id);
    await Promise.allSettled(
      ids.map(async (id) => {
        const scope = scopeForSource(id);
        if (scope) {
          await api.notificationMarkAllRead({}, { useScope: scope });
        }
      }),
    );
    emitNotificationInboxChanged();
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refreshSummary();
    const timer = window.setInterval(() => void refreshSummary(), pollMs);
    const onChange = () => void refreshSummary();
    const onSourcesChanged = () => void refreshSummary();
    window.addEventListener(NOTIFICATION_INBOX_CHANGED, onChange);
    window.addEventListener('remote_sources_changed', onSourcesChanged);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(NOTIFICATION_INBOX_CHANGED, onChange);
      window.removeEventListener('remote_sources_changed', onSourcesChanged);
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
