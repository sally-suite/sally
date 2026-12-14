import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from 'chat-list/components/ui/tabs';
import {
  addBrowserBookmark,
  fetchBrowserBookmarks,
  fetchBrowserHistory,
  formatBrowserVisitedAt,
  openUrlInEmbeddedBrowser,
  removeBrowserBookmark,
  type BrowserBookmarkEntry,
  type BrowserHistoryEntry,
} from 'chat-list/service/browser-history';

export interface BrowserHistorySidebarProps {
  projectId: number;
  sessionId: string;
  className?: string;
  onNavigated?: (url: string) => void;
  /** Ensure workspace preview column is showing the embedded browser. */
  onBeforeNavigate?: () => void;
}

type BrowserTab = 'bookmarks' | 'history';

function notifyRecordsChanged() {
  window.dispatchEvent(new CustomEvent('sally:browser-history-changed'));
}

export default function BrowserHistorySidebar(props: BrowserHistorySidebarProps) {
  const { projectId, sessionId, className, onNavigated, onBeforeNavigate } = props;
  const { t } = useTranslation(['base']);
  const [tab, setTab] = useState<BrowserTab>('bookmarks');
  const [query, setQuery] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [history, setHistory] = useState<BrowserHistoryEntry[]>([]);
  const [bookmarks, setBookmarks] = useState<BrowserBookmarkEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [openingUrl, setOpeningUrl] = useState<string | null>(null);
  const [busyUrl, setBusyUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQ(query.trim()), 250);
    return () => window.clearTimeout(id);
  }, [query]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, b] = await Promise.all([
        fetchBrowserHistory(projectId, debouncedQ || undefined),
        fetchBrowserBookmarks(projectId, debouncedQ || undefined),
      ]);
      setHistory(h);
      setBookmarks(b);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setHistory([]);
      setBookmarks([]);
    } finally {
      setLoading(false);
    }
  }, [projectId, debouncedQ]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const handler = () => void load();
    window.addEventListener('sally:browser-history-changed', handler);
    return () => window.removeEventListener('sally:browser-history-changed', handler);
  }, [load]);

  const bookmarkedUrls = useMemo(
    () => new Set(bookmarks.map((b) => b.url)),
    [bookmarks],
  );

  const openUrl = async (url: string, title?: string) => {
    setOpeningUrl(url);
    try {
      onBeforeNavigate?.();
      await openUrlInEmbeddedBrowser(projectId, sessionId, url, title);
      onNavigated?.(url);
      notifyRecordsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setOpeningUrl(null);
    }
  };

  const toggleBookmark = async (entry: { url: string; title: string }) => {
    setBusyUrl(entry.url);
    setError(null);
    try {
      if (bookmarkedUrls.has(entry.url)) {
        await removeBrowserBookmark(projectId, entry.url);
      } else {
        await addBrowserBookmark(projectId, entry.url, entry.title);
      }
      notifyRecordsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyUrl(null);
    }
  };

  const removeBookmark = async (url: string) => {
    setBusyUrl(url);
    try {
      await removeBrowserBookmark(projectId, url);
      notifyRecordsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyUrl(null);
    }
  };

  const renderRow = (
    key: string,
    title: string,
    url: string,
    meta: React.ReactNode,
    actions: React.ReactNode,
  ) => (
    <li key={key}>
      <div className="group flex gap-0.5 rounded-md hover:bg-accent">
        <button
          type="button"
          onClick={() => void openUrl(url, title)}
          disabled={openingUrl === url}
          className="flex min-w-0 flex-1 flex-col gap-0.5 px-2 py-1.5 text-left text-xs disabled:opacity-60"
        >
          <span className="flex items-start gap-1 font-medium text-foreground">
            {openingUrl === url ? (
              <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin" />
            ) : (
              <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" />
            )}
            <span className="line-clamp-2">{title}</span>
          </span>
          <span className="line-clamp-1 pl-4 text-[10px] text-muted-foreground">{url}</span>
          {meta ? <span className="pl-4 text-[10px] text-muted-foreground/80">{meta}</span> : null}
        </button>
        <div className="flex shrink-0 flex-col justify-center gap-0.5 pr-1 opacity-80 group-hover:opacity-100">
          {actions}
        </div>
      </div>
    </li>
  );

  const emptyBookmarks = (
    <p className="px-2 py-4 text-center text-xs text-muted-foreground">
      {t('desk.browser_bookmarks_empty', 'No bookmarks. Star an item in History or add lines to browser/bookmarks.txt.')}
    </p>
  );

  const emptyHistory = (
    <p className="px-2 py-4 text-center text-xs text-muted-foreground">
      {t('desk.browser_history_empty', 'No visits yet. Open a URL in the panel or ask the Agent to browse.')}
    </p>
  );

  return (
    <div
      className={cn(
        'flex h-full min-h-0 w-full flex-col bg-gray-50/80 dark:bg-muted/20',
        className,
      )}
    >
      <div className="shrink-0 space-y-2 border-b px-2 py-2 dark:border-border">
        <div className="flex items-center justify-between gap-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t('desk.browser_records', 'Saved pages')}
          </span>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded p-1 text-muted-foreground hover:bg-muted"
            title={t('common.refresh', 'Refresh')}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          </button>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('desk.browser_history_search', 'Search URL or title')}
            className="w-full rounded-md border border-input bg-background py-1.5 pl-7 pr-2 text-xs"
          />
        </div>
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as BrowserTab)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <TabsList className="mx-2 mt-2 grid h-8 w-auto grid-cols-2">
          <TabsTrigger value="bookmarks" className="text-xs">
            {t('desk.browser_bookmarks', 'Bookmarks')}
            {bookmarks.length > 0 ? (
              <span className="ml-1 text-[10px] text-muted-foreground">({bookmarks.length})</span>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="history" className="text-xs">
            {t('desk.browser_history', 'History')}
          </TabsTrigger>
        </TabsList>

        {error ? <p className="px-3 py-1 text-xs text-destructive">{error}</p> : null}

        <TabsContent value="bookmarks" className="mt-1 min-h-0 flex-1 overflow-y-auto p-1 data-[state=inactive]:hidden">
          {!loading && bookmarks.length === 0 ? emptyBookmarks : null}
          <ul className="space-y-0.5">
            {bookmarks.map((entry) =>
              renderRow(
                entry.url,
                entry.title,
                entry.url,
                null,
                (
                  <button
                    type="button"
                    title={t('desk.browser_remove_bookmark', 'Remove bookmark')}
                    disabled={busyUrl === entry.url}
                    onClick={() => void removeBookmark(entry.url)}
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ),
              ),
            )}
          </ul>
        </TabsContent>

        <TabsContent value="history" className="mt-1 min-h-0 flex-1 overflow-y-auto p-1 data-[state=inactive]:hidden">
          {!loading && history.length === 0 ? emptyHistory : null}
          <ul className="space-y-0.5">
            {history.map((entry) =>
              renderRow(
                `${entry.visitedAt}:${entry.url}`,
                entry.title,
                entry.url,
                formatBrowserVisitedAt(entry.visitedAt),
                (
                  <button
                    type="button"
                    title={
                      bookmarkedUrls.has(entry.url)
                        ? t('desk.browser_remove_bookmark', 'Remove bookmark')
                        : t('desk.browser_add_bookmark', 'Add bookmark')
                    }
                    disabled={busyUrl === entry.url}
                    onClick={() => void toggleBookmark(entry)}
                    className="rounded p-1 text-muted-foreground hover:bg-muted"
                  >
                    <Star
                      className={cn(
                        'h-3.5 w-3.5',
                        bookmarkedUrls.has(entry.url) && 'fill-amber-400 text-amber-500',
                      )}
                    />
                  </button>
                ),
              ),
            )}
          </ul>
        </TabsContent>
      </Tabs>

      <p className="shrink-0 border-t px-2 py-1.5 text-[10px] leading-snug text-muted-foreground dark:border-border">
        {t('desk.browser_files_hint', 'browser/bookmarks.txt · browser/history.txt')}
      </p>
    </div>
  );
}