import i18n from 'chat-list/locales/i18n';

import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Check, FileText, FolderKanban, Loader2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import api from '@api/index';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import {
  useNotificationInbox,
  getActiveEnterpriseSources,
  scopeForSource,
  type NotificationInboxItem,
} from 'chat-list/hook/useNotificationInbox';
import { emitNotificationInboxChanged } from 'chat-list/utils/notification-inbox';
import { getRemoteSources } from 'chat-list/local/remote';
import { chatHomePathForProject } from 'chat-list/utils/chat-project-path';
import { openExternal } from 'chat-list/native-bridge';
import { cn } from 'chat-list/lib/utils';
import { Button } from 'chat-list/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from 'chat-list/components/ui/sheet';

function formatRelativeTime(iso: string): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '';
  const diff = Date.now() - t;
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return i18n.t('enterprise.just_now');
  if (mins < 60) return i18n.t('enterprise.minutes_ago', { count: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return i18n.t('enterprise.hours_ago', { count: hours });
  const days = Math.floor(hours / 24);
  return i18n.t('enterprise.days_ago', { count: days });
}

function isActionableOpen(item: NotificationInboxItem): boolean {
  return item.actionRequired && item.actionStatus === 'open';
}

function itemKey(item: NotificationInboxItem): string {
  // Numeric ids can collide across enterprise sources — always scope by source.
  return `${item.sourceId ?? ''}-${item.id}`;
}

/** Build the enterprise-server document deep link and open it in the system browser. */
function openDocumentLink(item: NotificationInboxItem): void {
  if (!Number.isFinite(item.projectId) || (item.projectId as number) < 0) return;
  const source = getRemoteSources().find((s) => s.id === item.sourceId);
  const base = (source?.baseUrl || '').trim().replace(/\/+$/, '');
  if (!base) return;
  const payload = item.payload || {};
  const shareToken = payload.shareToken as string | undefined;
  if (shareToken) {
    const invitedAs = payload.invitedAs as string | undefined;
    const linkMode = payload.linkMode as string | undefined;
    const editSuffix =
      (item.type === 'document_share_invited' && invitedAs === 'edit') ||
      (item.type === 'document_share_approved' && linkMode === 'request_edit')
        ? '/edit'
        : '';
    openExternal(`${base}/chat#/share/d/${encodeURIComponent(shareToken)}${editSuffix}`);
    return;
  }
  const filePath = String(payload.filePath || '');
  if (filePath) {
    const ref = encodeURIComponent(filePath.replace(/^\/+/, ''));
    openExternal(`${base}/chat#/p/${item.projectId}/edit/${ref}`);
  }
}

const NotificationCenterDesk: React.FC = () => {
  const { t } = useTranslation(['base']);
  const navigate = useNavigate();
  const projects = useProjectStore((s) => s.projects);
  const { summary, loadInbox, markRead, markAllRead, refreshSummary } =
    useNotificationInbox();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'pending' | 'all'>('pending');
  const [items, setItems] = useState<NotificationInboxItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);
  const [sources, setSources] = useState(getActiveEnterpriseSources());

  useEffect(() => {
    const update = () => setSources(getActiveEnterpriseSources());
    update();
    window.addEventListener('remote_sources_changed', update);
    return () => {
      window.removeEventListener('remote_sources_changed', update);
    };
  }, []);

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const data = await loadInbox(tab, 80, 0);
      setItems(data?.items ?? []);
    } finally {
      setLoading(false);
    }
  }, [loadInbox, tab]);

  useEffect(() => {
    if (!open) return;
    void fetchList();
    void refreshSummary();
  }, [open, tab, fetchList, refreshSummary]);

  const afterAction = useCallback(async () => {
    emitNotificationInboxChanged();
    await fetchList();
    void refreshSummary();
  }, [fetchList, refreshSummary]);

  const handleApprove = async (item: NotificationInboxItem) => {
    if (!isActionableOpen(item) || !Number.isFinite(item.projectId) || (item.projectId as number) < 0) {
      return;
    }
    const scope = scopeForSource(item.sourceId);
    if (!scope) return;
    setActingId(itemKey(item));
    try {
      const payload = item.payload || {};
      const requester = String(payload.requesterEmail || item.actorEmail || '');
      if (item.type === 'project_access_request') {
        const role = (payload.requestedRole as 'editor' | 'viewer') || 'editor';
        await api.approveProjectAccess(
          { projectId: item.projectId, requesterEmail: requester, role },
          { useScope: scope },
        );
      } else if (item.type === 'document_share_request') {
        const filePath = String(payload.filePath || '');
        await api.documentShareApprove(
          { projectId: item.projectId, filePath, requesterEmail: requester },
          { useScope: scope },
        );
      }
      await markRead(item.id, item.sourceId);
      await afterAction();
    } finally {
      setActingId(null);
    }
  };

  const handleReject = async (item: NotificationInboxItem) => {
    if (!isActionableOpen(item) || !Number.isFinite(item.projectId) || (item.projectId as number) < 0) {
      return;
    }
    const scope = scopeForSource(item.sourceId);
    if (!scope) return;
    setActingId(itemKey(item));
    try {
      const payload = item.payload || {};
      const requester = String(payload.requesterEmail || item.actorEmail || '');
      if (item.type === 'project_access_request') {
        await api.rejectProjectAccess(
          { projectId: item.projectId, requesterEmail: requester },
          { useScope: scope },
        );
      } else if (item.type === 'document_share_request') {
        const filePath = String(payload.filePath || '');
        await api.documentShareReject(
          { projectId: item.projectId, filePath, requesterEmail: requester },
          { useScope: scope },
        );
      }
      await markRead(item.id, item.sourceId);
      await afterAction();
    } finally {
      setActingId(null);
    }
  };

  const handleOpenDetail = async (item: NotificationInboxItem) => {
    if (!item.read) {
      await markRead(item.id, item.sourceId);
      setItems((prev) =>
        prev.map((row) =>
          itemKey(row) === itemKey(item) ? { ...row, read: true } : row,
        ),
      );
    }
    if (item.type.startsWith('document')) {
      openDocumentLink(item);
      return;
    }
    if (
      (item.type === 'project_access_approved' || item.type === 'project_access_rejected') &&
      Number.isFinite(item.projectId)
    ) {
      const proj = (projects as Array<Record<string, any>> | undefined)?.find(
        (p) =>
          p &&
          p.backend === 'remote' &&
          p.sourceId === item.sourceId &&
          p.id === item.projectId,
      );
      if (proj) {
        navigate(chatHomePathForProject(proj as any));
      }
    }
  };

  if (sources.length === 0) {
    return null;
  }

  const badge = summary.actionableCount;
  const multiSource = sources.length > 1;

  return (
    <>
      <button
        type="button"
        className="relative p-1.5 rounded-lg text-gray-500 hover:bg-gray-200 hover:text-gray-800 transition-colors dark:hover:bg-accent dark:text-muted-foreground dark:hover:text-foreground"
        title={t('notification.center', 'Messages')}
        aria-label={t('notification.center', 'Messages')}
        onClick={() => {
          setOpen(true);
          void refreshSummary();
        }}
      >
        <Bell className="h-4 w-4" />
        {badge > 0 && (
          <span
            className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-red-500 text-[9px] font-semibold text-white flex items-center justify-center leading-none"
            aria-hidden
          >
            {badge > 9 ? '9+' : badge}
          </span>
        )}
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="right" className="w-full sm:max-w-md flex flex-col p-0 gap-0">
        <SheetHeader className="px-4 py-3 border-b dark:border-border shrink-0">
          <div className="flex items-center justify-between pr-6">
            <SheetTitle className="text-base">
              {t('notification.center', 'Messages')}
            </SheetTitle>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => void markAllRead().then(() => fetchList())}
            >
              {t('notification.mark_all_read', 'Mark all read')}
            </Button>
          </div>
          <div className="flex gap-1 mt-2">
            {(['pending', 'all'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={cn(
                  'px-3 py-1 rounded-full text-xs font-medium transition-colors',
                  tab === key
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-gray-100 text-gray-600 dark:bg-secondary dark:text-foreground',
                )}
              >
                {key === 'pending'
                  ? t('notification.tab_pending', 'Pending')
                  : t('notification.tab_all', 'All')}
                {key === 'pending' && badge > 0 ? ` (${badge})` : ''}
              </button>
            ))}
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto min-h-0">
          {loading && items.length === 0 ? (
            <div className="flex items-center justify-center py-16 text-gray-400">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : items.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-muted-foreground text-center py-16 px-4">
              {tab === 'pending'
                ? t('notification.empty_pending', 'No pending items')
                : t('notification.empty_all', 'No messages yet')}
            </p>
          ) : (
            <ul className="divide-y dark:divide-border">
              {items.map((item) => {
                const openAction = isActionableOpen(item);
                const busy = actingId === itemKey(item);
                const Icon =
                  item.type.startsWith('document') ? FileText : FolderKanban;
                return (
                  <li
                    key={itemKey(item)}
                    className={cn(
                      'px-4 py-3 hover:bg-gray-50 dark:hover:bg-card/50 transition-colors',
                      !item.read && 'bg-primary/[0.03]',
                    )}
                  >
                    <button
                      type="button"
                      className="w-full text-left"
                      onClick={() => void handleOpenDetail(item)}
                    >
                      <div className="flex gap-2">
                        <Icon className="h-4 w-4 text-gray-400 shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium text-gray-900 dark:text-foreground">
                              {item.title}
                            </p>
                            <span className="text-[10px] text-gray-400 shrink-0">
                              {formatRelativeTime(item.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-gray-600 dark:text-foreground mt-0.5 line-clamp-2">
                            {item.summary}
                          </p>
                          {item.message && (
                            <p className="text-[11px] text-gray-500 dark:text-muted-foreground mt-1 line-clamp-2 italic">
                              「{item.message}」
                            </p>
                          )}
                          <p className="text-[10px] text-gray-400 mt-1 truncate">
                            {[
                              multiSource ? item.sourceLabel : '',
                              item.projectName,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                      </div>
                    </button>
                    {openAction && (
                      <div className="flex gap-2 mt-2 ml-6">
                        <Button
                          type="button"
                          size="sm"
                          className="h-7 text-xs flex-1"
                          disabled={busy}
                          onClick={() => void handleApprove(item)}
                        >
                          {busy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <>
                              <Check className="h-3 w-3 mr-1" />
                              {t('common.approve', 'Approve')}
                            </>
                          )}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs flex-1"
                          disabled={busy}
                          onClick={() => void handleReject(item)}
                        >
                          <X className="h-3 w-3 mr-1" />
                          {t('common.reject', 'Reject')}
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </SheetContent>
      </Sheet>
    </>
  );
};

export default NotificationCenterDesk;
