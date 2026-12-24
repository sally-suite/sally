import api from 'chat-list/api/api';
import { gen } from 'chat-list/utils/api';
import type { RequestConfig } from 'chat-list/utils/request';

const browserHistoryList = gen(api.browserHistoryList);
const browserBookmarksList = gen(api.browserBookmarksList);
const browserBookmarkAdd = gen(api.browserBookmarkAdd);
const browserBookmarkRemove = gen(api.browserBookmarkRemove);
const browserNavigate = gen(api.browserNavigate);
const browserHistoryRecord = gen(api.browserHistoryRecord);

type DeskBrowserNavigate = (
  payload: { sessionId: string; url: string },
) => Promise<{ ok: boolean; url?: string; title?: string; message?: string }>;

export type BrowserHistoryEntry = {
  visitedAt: string;
  url: string;
  title: string;
  raw: string;
};

export type BrowserBookmarkEntry = {
  url: string;
  title: string;
  raw: string;
};

const localDesk: Pick<RequestConfig, 'useLocalScope'> = { useLocalScope: true };

export async function fetchBrowserHistory(
  projectId: number,
  q?: string,
): Promise<BrowserHistoryEntry[]> {
  const data = await browserHistoryList(
    { projectId: String(projectId), ...(q ? { q } : {}) },
    localDesk,
  );
  return Array.isArray(data) ? data : [];
}

export async function fetchBrowserBookmarks(
  projectId: number,
  q?: string,
): Promise<BrowserBookmarkEntry[]> {
  const data = await browserBookmarksList(
    { projectId: String(projectId), ...(q ? { q } : {}) },
    localDesk,
  );
  return Array.isArray(data) ? data : [];
}

export async function addBrowserBookmark(
  projectId: number,
  url: string,
  title?: string,
): Promise<void> {
  await browserBookmarkAdd({ projectId, url, title }, localDesk);
}

export async function removeBrowserBookmark(projectId: number, url: string): Promise<void> {
  await browserBookmarkRemove({ projectId, url }, localDesk);
}

export async function openUrlInEmbeddedBrowser(
  projectId: number,
  sessionId: string,
  url: string,
  title?: string,
): Promise<void> {
  const deskNavigate = (window as Window & {
    electronAPI?: { browser?: { navigate?: DeskBrowserNavigate } };
  }).electronAPI?.browser?.navigate;

  if (deskNavigate) {
    const result = await deskNavigate({ sessionId, url });
    if (!result?.ok) {
      throw new Error(result?.message || 'Failed to open URL in embedded browser');
    }
    await browserHistoryRecord(
      {
        projectId,
        url,
        title: title?.trim() || result.title,
      },
      localDesk,
    );
    return;
  }

  await browserNavigate({ projectId, sessionId, url, title }, localDesk);
}

/** Short local time label for history rows. */
export function formatBrowserVisitedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}