/**
 * Project-local browser visit log under `<project>/browser/`.
 * Plain UTF-8 lines for grep and agent file_read.
 */
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';

export const BROWSER_DIR = 'browser';
export const BROWSER_HISTORY_FILE = 'browser/history.txt';
export const BROWSER_README_FILE = 'browser/README.txt';

const README_BODY = `Browser history for this project (UTF-8 plain text).
One visit per line:
[ISO8601] URL — Page title

Search with file_read/grep or the Browser panel search box.
Agent browser_navigate appends here automatically on desk.
`;

/** `[2025-01-01T00:00:00.000Z] https://example.com — Title */
const HISTORY_LINE_RE = /^\[([^\]]+)\]\s+(\S+)\s+[—-]\s*(.*)$/;

export type BrowserHistoryEntry = {
  visitedAt: string;
  url: string;
  title: string;
  raw: string;
};

function historyAbs(projectRoot: string): string {
  return path.join(projectRoot, BROWSER_HISTORY_FILE);
}

export async function ensureBrowserFolder(projectRoot: string): Promise<void> {
  await fs.mkdir(path.join(projectRoot, BROWSER_DIR), { recursive: true });
  const readmePath = path.join(projectRoot, BROWSER_README_FILE);
  if (!fsSync.existsSync(readmePath)) {
    await fs.writeFile(readmePath, README_BODY, 'utf8');
  }
}

export function parseHistoryLine(line: string): BrowserHistoryEntry | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  const m = trimmed.match(HISTORY_LINE_RE);
  if (!m) return null;
  return {
    visitedAt: m[1],
    url: m[2],
    title: (m[3] || '').trim() || m[2],
    raw: trimmed,
  };
}

export async function appendBrowserHistory(
  projectRoot: string,
  entry: { url: string; title?: string },
): Promise<void> {
  const url = String(entry.url ?? '').trim();
  if (!url.startsWith('http://') && !url.startsWith('https://')) return;
  await ensureBrowserFolder(projectRoot);
  const title = String(entry.title ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 500) || url;
  const line = `[${new Date().toISOString()}] ${url} — ${title}\n`;
  await fs.appendFile(historyAbs(projectRoot), line, 'utf8');
}

export async function listBrowserHistory(
  projectRoot: string,
  options?: { q?: string; limit?: number },
): Promise<BrowserHistoryEntry[]> {
  const limit = Math.min(Math.max(options?.limit ?? 200, 1), 2000);
  const q = (options?.q ?? '').trim().toLowerCase();
  const filePath = historyAbs(projectRoot);
  if (!fsSync.existsSync(filePath)) {
    await ensureBrowserFolder(projectRoot);
    return [];
  }
  const text = await fs.readFile(filePath, 'utf8');
  const entries: BrowserHistoryEntry[] = [];
  for (const line of text.split(/\r?\n/)) {
    const parsed = parseHistoryLine(line);
    if (parsed) entries.push(parsed);
  }
  let filtered = entries;
  if (q) {
    filtered = entries.filter(
      (e) =>
        e.url.toLowerCase().includes(q) ||
        e.title.toLowerCase().includes(q) ||
        e.raw.toLowerCase().includes(q),
    );
  }
  return filtered.slice(-limit).reverse();
}