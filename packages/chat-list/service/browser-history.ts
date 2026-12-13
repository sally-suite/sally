import api from 'chat-list/api/api';
import { gen } from 'chat-list/utils/api';
import type { RequestConfig } from 'chat-list/utils/request';

const browserHistoryList = gen(api.browserHistoryList);
const browserNavigate = gen(api.browserNavigate);

export type BrowserHistoryEntry = {
  visitedAt: string;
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

export async function openUrlInEmbeddedBrowser(
  projectId: number,
  sessionId: string,
  url: string,
): Promise<void> {
  await browserNavigate({ projectId, sessionId, url }, localDesk);
}