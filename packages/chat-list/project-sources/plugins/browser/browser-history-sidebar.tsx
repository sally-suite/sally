import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink, Loader2, RefreshCw, Search } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import {
  fetchBrowserHistory,
  openUrlInEmbeddedBrowser,
  type BrowserHistoryEntry,
} from 'chat-list/service/browser-history';

export interface BrowserHistorySidebarProps {
  projectId: number;
  sessionId: string;
  className?: string;
  onNavigated?: (url: string) => void;
}

export default function BrowserHistorySidebar(props: BrowserHistorySidebarProps) {
  const { projectId, sessionId, className, onNavigated } = props;
  const { t } = useTranslation(['base']);
  const [query, setQuery] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [entries, setEntries] = useState<BrowserHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [openingUrl, setOpeningUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQ(query.trim()), 250);
    return () => window.clearTimeout(id);
  }, [query]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchBrowserHistory(projectId, debouncedQ || undefined);
      setEntries(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setEntries([]);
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

  const openEntry = async (entry: BrowserHistoryEntry) => {
    setOpeningUrl(entry.url);
    try {
      await openUrlInEmbeddedBrowser(projectId, sessionId, entry.url);
      onNavigated?.(entry.url);
      window.dispatchEvent(new CustomEvent('sally:browser-history-changed'));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setOpeningUrl(null);
    }
  };

  return (
    <div
      className={cn(
        'flex h-full min-h-0 w-[min(100%,280px)] shrink-0 flex-col border-r border-gray-200 bg-gray-50/80 dark:border-border dark:bg-muted/20',
        className,
      )}
    >
      <div className="shrink-0 space-y-2 border-b px-2 py-2 dark:border-border">
        <div className="flex items-center justify-between gap-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t('desk.browser_history', 'History')}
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
        <p className="text-[10px] leading-snug text-muted-foreground">
          {t('desk.browser_history_hint', 'Saved under project browser/history.txt')}
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1">
        {error ? (
          <p className="px-2 py-2 text-xs text-destructive">{error}</p>
        ) : null}
        {!loading && entries.length === 0 ? (
          <p className="px-2 py-4 text-center text-xs text-muted-foreground">
            {t('desk.browser_history_empty', 'No visits yet. Open a URL in the panel or ask the Agent to browse.')}
          </p>
        ) : null}
        <ul className="space-y-0.5">
          {entries.map((entry) => (
            <li key={`${entry.visitedAt}:${entry.url}`}>
              <button
                type="button"
                onClick={() => void openEntry(entry)}
                disabled={openingUrl === entry.url}
                className="flex w-full flex-col gap-0.5 rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent disabled:opacity-60"
              >
                <span className="flex items-start gap-1 font-medium text-foreground">
                  {openingUrl === entry.url ? (
                    <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin" />
                  ) : (
                    <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" />
                  )}
                  <span className="line-clamp-2">{entry.title}</span>
                </span>
                <span className="line-clamp-1 pl-4 text-[10px] text-muted-foreground">{entry.url}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}