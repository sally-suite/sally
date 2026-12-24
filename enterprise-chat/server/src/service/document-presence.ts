/**
 * In-memory document online presence (MVP).
 * Replaced later with Redis/DB when scaling horizontally.
 */

const HEARTBEAT_TTL_MS = 90_000;

type DocKey = string;

interface SessionEntry {
  lastSeen: number;
  email: string;
  /** Only true for users in an editable OnlyOffice session (counts toward co-edit lock). */
  countsAsEditor: boolean;
}

interface DocPresence {
  sessions: Map<string, SessionEntry>;
}

const byDoc = new Map<DocKey, DocPresence>();

function docKey(projectId: number, filePath: string): DocKey {
  return `${projectId}:${filePath}`;
}

function pruneStale(doc: DocPresence): void {
  const now = Date.now();
  for (const [sid, entry] of doc.sessions) {
    if (now - entry.lastSeen > HEARTBEAT_TTL_MS) {
      doc.sessions.delete(sid);
    }
  }
}

export type DocumentLifecycleState = 'IDLE' | 'ONLINE_EDITING';

function countEditors(doc: DocPresence): { sessionCount: number; uniqueEditors: number } {
  const editorSessions = [...doc.sessions.values()].filter((e) => e.countsAsEditor);
  const emails = new Set<string>();
  for (const entry of editorSessions) {
    if (entry.email) emails.add(entry.email);
  }
  return { sessionCount: editorSessions.length, uniqueEditors: emails.size };
}

export function touchDocumentSession(
  projectId: number,
  filePath: string,
  sessionId: string,
  email: string,
  countsAsEditor = true,
): { sessionCount: number; uniqueEditors: number } {
  const key = docKey(projectId, filePath);
  let doc = byDoc.get(key);
  if (!doc) {
    doc = { sessions: new Map() };
    byDoc.set(key, doc);
  }
  pruneStale(doc);
  doc.sessions.set(sessionId, {
    lastSeen: Date.now(),
    email: email.trim().toLowerCase(),
    countsAsEditor: !!countsAsEditor,
  });
  return countEditors(doc);
}

export function releaseDocumentSession(
  projectId: number,
  filePath: string,
  sessionId: string,
): { sessionCount: number; uniqueEditors: number } {
  const key = docKey(projectId, filePath);
  const doc = byDoc.get(key);
  if (!doc) return { sessionCount: 0, uniqueEditors: 0 };
  doc.sessions.delete(sessionId);
  pruneStale(doc);
  if (doc.sessions.size === 0) {
    byDoc.delete(key);
    return { sessionCount: 0, uniqueEditors: 0 };
  }
  return countEditors(doc);
}

export type DocumentPresenceEditor = {
  email: string;
};

/** Unique editor emails currently in an editable session on this document. */
export function listDocumentEditors(
  projectId: number,
  filePath: string,
): DocumentPresenceEditor[] {
  const key = docKey(projectId, filePath);
  const doc = byDoc.get(key);
  if (!doc) return [];
  pruneStale(doc);
  const emails = new Set<string>();
  for (const entry of doc.sessions.values()) {
    if (entry.countsAsEditor && entry.email) {
      emails.add(entry.email);
    }
  }
  return [...emails].sort().map((email) => ({ email }));
}

export function getDocumentPresence(projectId: number, filePath: string): {
  onlineCount: number;
  sessionCount: number;
  uniqueEditors: number;
  state: DocumentLifecycleState;
  editors: DocumentPresenceEditor[];
} {
  const key = docKey(projectId, filePath);
  const doc = byDoc.get(key);
  if (!doc) {
    return {
      onlineCount: 0,
      sessionCount: 0,
      uniqueEditors: 0,
      state: 'IDLE',
      editors: [],
    };
  }
  pruneStale(doc);
  const { sessionCount, uniqueEditors } = countEditors(doc);
  return {
    onlineCount: uniqueEditors,
    sessionCount,
    uniqueEditors,
    state: sessionCount > 0 ? 'ONLINE_EDITING' : 'IDLE',
    editors: listDocumentEditors(projectId, filePath),
  };
}
