/**
 * In-memory document online presence (MVP).
 * Replaced later with Redis/DB when scaling horizontally.
 */

const HEARTBEAT_TTL_MS = 90_000;

type DocKey = string;

interface SessionEntry {
  lastSeen: number;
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

export function touchDocumentSession(
  projectId: number,
  filePath: string,
  sessionId: string,
): number {
  const key = docKey(projectId, filePath);
  let doc = byDoc.get(key);
  if (!doc) {
    doc = { sessions: new Map() };
    byDoc.set(key, doc);
  }
  pruneStale(doc);
  doc.sessions.set(sessionId, { lastSeen: Date.now() });
  return doc.sessions.size;
}

export function releaseDocumentSession(
  projectId: number,
  filePath: string,
  sessionId: string,
): number {
  const key = docKey(projectId, filePath);
  const doc = byDoc.get(key);
  if (!doc) return 0;
  doc.sessions.delete(sessionId);
  pruneStale(doc);
  if (doc.sessions.size === 0) {
    byDoc.delete(key);
    return 0;
  }
  return doc.sessions.size;
}

export function getDocumentPresence(projectId: number, filePath: string): {
  onlineCount: number;
  state: DocumentLifecycleState;
} {
  const key = docKey(projectId, filePath);
  const doc = byDoc.get(key);
  if (!doc) {
    return { onlineCount: 0, state: 'IDLE' };
  }
  pruneStale(doc);
  const onlineCount = doc.sessions.size;
  return {
    onlineCount,
    state: onlineCount > 0 ? 'ONLINE_EDITING' : 'IDLE',
  };
}
