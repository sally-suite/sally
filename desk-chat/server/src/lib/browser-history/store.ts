/**
 * Project-local browser data under `<project>/browser/`.
 * Plain UTF-8 for grep and agent file_read.
 */
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';

export const BROWSER_DIR = 'browser';
export const BROWSER_HISTORY_FILE = 'browser/history.txt';
export const BROWSER_BOOKMARKS_FILE = 'browser/bookmarks.txt';
export const BROWSER_README_FILE = 'browser/README.txt';

/** Max visit lines kept in history.txt (oldest dropped automatically). */
export const MAX_BROWSER_HISTORY_ENTRIES = 500;

/** Max bookmark lines in bookmarks.txt (new saves rejected when full). */
export const MAX_BROWSER_BOOKMARKS = 200;

const README_BODY = `Browser data for this project (UTF-8 plain text).

history.txt — automatic visit log, one line per visit:
  [ISO8601] URL — Page title
  (keeps newest ${MAX_BROWSER_HISTORY_ENTRIES} visits)

bookmarks.txt — manual favorites (panel star button or edit by hand):
  URL — Page title
  (max ${MAX_BROWSER_BOOKMARKS} bookmarks)

Search with file_read/grep or the Browser panel. Agent browser_navigate appends history.txt on desk.
`;

/** `[2025-01-01T00:00:00.000Z] https://example.com — Title */
const HISTORY_LINE_RE = /^\[([^\]]+)\]\s+(\S+)\s+[—-]\s*(.*)$/;

/** `https://example.com — Title` */
const BOOKMARK_LINE_RE = /^(\S+)\s+[—-]\s*(.*)$/;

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

function historyAbs(projectRoot: string): string {
  return path.join(projectRoot, BROWSER_HISTORY_FILE);
}

function bookmarksAbs(projectRoot: string): string {
  return path.join(projectRoot, BROWSER_BOOKMARKS_FILE);
}

function normalizeTitle(title: string | undefined, url: string): string {
  return (
    String(title ?? '')
      .replace(/[\r\n]+/g, ' ')
      .trim()
      .slice(0, 500) || url
  );
}

/** Chromium error page titles — do not persist as history/bookmark labels. */
function isFailedNavigationTitle(title: string): boolean {
  const t = title.trim();
  if (/^ERR_/i.test(t)) return true;
  return t.includes('ERR_ABORTED') || t.includes('(-3)');
}

function isHttpUrl(url: string): boolean {
  return url.startsWith('http://') || url.startsWith('https://');
}

/** Compare visits: ignore fragment; normalize for dedupe. */
function historyUrlKey(url: string): string {
  const t = String(url ?? '').trim();
  try {
    const u = new URL(t);
    u.hash = '';
    return u.toString();
  } catch {
    return t;
  }
}

/** Newest visit per URL first (input in file chronological order). */
function dedupeHistoryNewestFirst(entries: BrowserHistoryEntry[]): BrowserHistoryEntry[] {
  const seen = new Set<string>();
  const out: BrowserHistoryEntry[] = [];
  for (let i = entries.length - 1; i >= 0; i--) {
    const key = historyUrlKey(entries[i].url);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entries[i]);
  }
  return out;
}

export async function ensureBrowserFolder(projectRoot: string): Promise<void> {
  await fs.mkdir(path.join(projectRoot, BROWSER_DIR), { recursive: true });
  const readmePath = path.join(projectRoot, BROWSER_README_FILE);
  if (!fsSync.existsSync(readmePath)) {
    await fs.writeFile(readmePath, README_BODY, 'utf8');
  }
  const bookmarksPath = bookmarksAbs(projectRoot);
  if (!fsSync.existsSync(bookmarksPath)) {
    await fs.writeFile(bookmarksPath, '# URL — Title (one bookmark per line)\n', 'utf8');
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

export function parseBookmarkLine(line: string): BrowserBookmarkEntry | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  if (trimmed.startsWith('[')) return null;
  const m = trimmed.match(BOOKMARK_LINE_RE);
  if (!m || !isHttpUrl(m[1])) return null;
  return {
    url: m[1],
    title: (m[2] || '').trim() || m[1],
    raw: trimmed,
  };
}

async function writeTrimmedHistory(projectRoot: string, recordLines: string[]): Promise<void> {
  const kept = recordLines
    .map((l) => l.trim())
    .filter((l) => parseHistoryLine(l))
    .slice(-MAX_BROWSER_HISTORY_ENTRIES);
  const filePath = historyAbs(projectRoot);
  if (kept.length === 0) {
    if (fsSync.existsSync(filePath)) await fs.writeFile(filePath, '', 'utf8');
    return;
  }
  await fs.writeFile(filePath, `${kept.join('\n')}\n`, 'utf8');
}

export async function appendBrowserHistory(
  projectRoot: string,
  entry: { url: string; title?: string },
): Promise<void> {
  const url = String(entry.url ?? '').trim();
  if (!isHttpUrl(url)) return;
  await ensureBrowserFolder(projectRoot);
  const rawTitle = normalizeTitle(entry.title, url);
  if (isFailedNavigationTitle(rawTitle)) return;
  const title = rawTitle;
  const newRecord = `[${new Date().toISOString()}] ${url} — ${title}`;
  const filePath = historyAbs(projectRoot);
  const urlKey = historyUrlKey(url);
  const records: string[] = [];
  if (fsSync.existsSync(filePath)) {
    for (const line of await readLines(filePath)) {
      const parsed = parseHistoryLine(line);
      if (!parsed) continue;
      if (historyUrlKey(parsed.url) === urlKey) continue;
      records.push(line.trim());
    }
  }
  records.push(newRecord);
  await writeTrimmedHistory(projectRoot, records);
}

async function readLines(filePath: string): Promise<string[]> {
  if (!fsSync.existsSync(filePath)) return [];
  const text = await fs.readFile(filePath, 'utf8');
  return text.split(/\r?\n/);
}

export async function listBrowserHistory(
  projectRoot: string,
  options?: { q?: string; limit?: number },
): Promise<BrowserHistoryEntry[]> {
  const limit = Math.min(Math.max(options?.limit ?? 200, 1), 2000);
  const q = (options?.q ?? '').trim().toLowerCase();
  await ensureBrowserFolder(projectRoot);
  const entries: BrowserHistoryEntry[] = [];
  for (const line of await readLines(historyAbs(projectRoot))) {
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
  return dedupeHistoryNewestFirst(filtered).slice(0, limit);
}

export async function listBrowserBookmarks(
  projectRoot: string,
  options?: { q?: string; limit?: number },
): Promise<BrowserBookmarkEntry[]> {
  const limit = Math.min(Math.max(options?.limit ?? 500, 1), 2000);
  const q = (options?.q ?? '').trim().toLowerCase();
  await ensureBrowserFolder(projectRoot);
  const entries: BrowserBookmarkEntry[] = [];
  for (const line of await readLines(bookmarksAbs(projectRoot))) {
    const parsed = parseBookmarkLine(line);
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
  return filtered.slice(0, limit);
}

export async function addBrowserBookmark(
  projectRoot: string,
  entry: { url: string; title?: string },
): Promise<void> {
  const url = String(entry.url ?? '').trim();
  if (!isHttpUrl(url)) {
    throw new Error('Only http(s) URLs are allowed');
  }
  await ensureBrowserFolder(projectRoot);
  const title = normalizeTitle(entry.title, url);
  const newLine = `${url} — ${title}`;
  const filePath = bookmarksAbs(projectRoot);
  const lines = await readLines(filePath);
  const out: string[] = [];
  let replaced = false;
  for (const line of lines) {
    const parsed = parseBookmarkLine(line);
    if (parsed && parsed.url === url) {
      if (!replaced) {
        out.push(newLine);
        replaced = true;
      }
      continue;
    }
    out.push(line);
  }
  const entryCount = out.filter((line) => parseBookmarkLine(line)).length;
  if (!replaced) {
    if (entryCount >= MAX_BROWSER_BOOKMARKS) {
      throw new Error(
        `Bookmark limit reached (${MAX_BROWSER_BOOKMARKS}). Remove a bookmark before adding another.`,
      );
    }
    out.push(newLine);
  }
  const body = out.join('\n').replace(/\n*$/, '\n');
  await fs.writeFile(filePath, body, 'utf8');
}

export async function removeBrowserBookmark(projectRoot: string, url: string): Promise<boolean> {
  const target = String(url ?? '').trim();
  if (!target) return false;
  const filePath = bookmarksAbs(projectRoot);
  if (!fsSync.existsSync(filePath)) return false;
  const lines = await readLines(filePath);
  const kept = lines.filter((line) => {
    const parsed = parseBookmarkLine(line);
    return !parsed || parsed.url !== target;
  });
  if (kept.length === lines.length) return false;
  await fs.writeFile(filePath, `${kept.join('\n').replace(/\n*$/, '\n')}`, 'utf8');
  return true;
}