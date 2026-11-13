/**
 * In-process session persistence primitives, shared by the HTTP routes
 * (routes/history.ts) and the agent-loop background persister
 * (services/agent-loop/session-persist.ts).
 *
 * Semantics mirror the frontend `session-sync-core` protocol: idempotent
 * upserts keyed by message `_id`, replace-style memory/tree writes. The
 * desk server keeps the single-table JSON blob schema; each write is a
 * read-modify-write on the blob columns.
 * @module services/history/persist
 */

import Session from '../../models/sessions';

/** Parse the raw JSON blob columns of a session row. */
export const parseBlob = (raw: unknown): any => {
  if (!raw) return null;
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export interface PersistResult {
  code: number;
  data: any;
  message: string;
}

/** Error shape for callers that need to distinguish "not found" from failures. */
export class PersistError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

/**
 * Create/update a session row. Mirrors POST /save_session: when the payload
 * is metadata-only (empty messages/memory, no tree) the existing blob columns
 * are preserved so incremental metadata saves never wipe content.
 */
/**
 * TODO(temp-diag): trace stale client writes over server-persisted rows.
 */
function diagSave(source: string, sessionId: string, messages: any[]): void {
  const msgs = messages || [];
  const running = msgs.filter((m: any) => m?.type === 'tool' && m?.tool?.status === 'running');
  console.warn(`[persist:diag] ${source} session=${sessionId} msgs=${msgs.length} running=${running.length}${running.length ? ' ids=' + running.map((m: any) => m._id).join(',') : ''}`);
}

export async function saveSessionRecord(email: string, sessionData: any): Promise<PersistResult> {
  const existing = await Session.findByPk(sessionData.id);

  const metadataOnly =
    (!sessionData.messages || sessionData.messages.length === 0) &&
    (!sessionData.memory || sessionData.memory.length === 0) &&
    !sessionData.tree;

  const existingData: any = existing ? (existing.toJSON ? existing.toJSON() : existing) : null;

  const record: any = {
    id: sessionData.id,
    email,
    agent: sessionData.agent || '',
    model: sessionData.model || '',
    input: sessionData.input || '',
    messages: metadataOnly && existingData
      ? existingData.messages
      : (sessionData.messages || []),
    memory: metadataOnly && existingData
      ? existingData.memory
      : (sessionData.memory || []),
    images: sessionData.images || null,
    tasks: sessionData.tasks || [],
    projectId: sessionData.projectId !== undefined && sessionData.projectId !== null ? sessionData.projectId : null,
    pinned: sessionData.pinned !== undefined ? sessionData.pinned : (existing?.getDataValue('pinned') || false),
    tree: metadataOnly && existingData ? existingData.tree : (sessionData.tree || null),
  };

  if (existing) {
    record.createdAt = existing.getDataValue('createdAt');
  }

    diagSave('save_session', record.id, record.messages);
  await Session.upsert(record);

  return { code: 0, data: record, message: existing ? 'Session updated' : 'Session created' };
}

/** Full split sync (same shape as save_session with full content; rebuilds blobs). */
export async function syncSessionRecord(email: string, sessionData: any): Promise<PersistResult> {
  const existing = await Session.findByPk(sessionData.id);
  const record: any = {
    id: sessionData.id,
    email,
    agent: sessionData.agent || '',
    model: sessionData.model || '',
    input: sessionData.input || '',
    messages: (sessionData.messages || []).filter((m: any) => m && m.type !== 'card'),
    memory: sessionData.memory || [],
    images: null,
    tasks: sessionData.tasks || [],
    projectId: sessionData.projectId !== undefined && sessionData.projectId !== null ? sessionData.projectId : null,
    pinned: sessionData.pinned !== undefined ? sessionData.pinned : (existing?.getDataValue('pinned') || false),
    tree: sessionData.tree || null,
  };
  if (existing) {
    record.createdAt = existing.getDataValue('createdAt');
  }
  diagSave('save_session', record.id, record.messages);
  await Session.upsert(record);
  return { code: 0, data: { id: sessionData.id }, message: existing ? 'Session updated' : 'Session created' };
}

/** Append/upsert messages, merge by `_id`. Throws PersistError(404) if the session does not exist. */
export async function upsertSessionMessages(email: string, sessionId: string, incoming: any[]): Promise<PersistResult> {
  const list = (incoming || []).filter((m: any) => m && m.type !== 'card');
  if (!list.length) {
    return { code: 0, data: { sessionId }, message: 'Messages upserted' };
  }

  const session = await Session.findOne({ where: { id: sessionId, email } });
  if (!session) throw new PersistError(404, 'Session not found');

  const current: any[] = parseBlob(session.getDataValue('messages')) || [];
  const byId = new Map<string, any>();
  for (const m of current) {
    if (m && m._id != null) byId.set(String(m._id), m);
  }
  for (const m of list) {
    // Upsert semantics: existing _id refreshes content, new _id appends.
    if (m._id != null && byId.has(String(m._id))) {
      byId.set(String(m._id), { ...byId.get(String(m._id)), ...m });
    } else {
      current.push(m);
      if (m._id != null) byId.set(String(m._id), m);
    }
  }
  await session.update({ messages: current });
  // TODO(temp-diag): remove once the stale-messages-overwrite is traced.
  console.warn('[persist:diag] upsert_messages WROTE', new Date().toISOString(),
    'session=' + sessionId, 'total=' + current.length,
    current.map((m: any) => `${m.tool ? m.tool.name : m.type}:${m.tool ? m.tool.status : String(m.content ?? '').length}`).join(' '));
  return { code: 0, data: { sessionId }, message: 'Messages upserted' };
}

/** Remove one message by its `_id`. Throws PersistError(404) if the session does not exist. */
export async function deleteSessionMessage(email: string, sessionId: string, id: string): Promise<PersistResult> {
  const session = await Session.findOne({ where: { id: sessionId, email } });
  if (!session) throw new PersistError(404, 'Session not found');

  const current: any[] = parseBlob(session.getDataValue('messages')) || [];
  const next = current.filter((m) => !(m && String(m._id) === String(id)));
  if (next.length !== current.length) {
    await session.update({ messages: next });
  }
  return { code: 0, data: null, message: 'Message deleted' };
}

/** Replace memory for a session. Throws PersistError(404) if the session does not exist. */
export async function upsertSessionMemory(email: string, sessionId: string, memory: any[]): Promise<PersistResult> {
  const session = await Session.findOne({ where: { id: sessionId, email } });
  if (!session) throw new PersistError(404, 'Session not found');

  await session.update({ memory: memory || [] });
  return { code: 0, data: null, message: 'Memory upserted' };
}

/** Upsert the conversation tree. Throws PersistError(404) if the session does not exist. */
export async function saveSessionTree(email: string, sessionId: string, tree: any): Promise<PersistResult> {
  const session = await Session.findOne({ where: { id: sessionId, email } });
  if (!session) throw new PersistError(404, 'Session not found');

  await session.update({ tree: tree || null });
  return { code: 0, data: null, message: 'Tree saved' };
}

/**
 * Append conversation turns (role messages) to the session's existing memory
 * without replacing it — the agent-loop persister only knows the turns it ran,
 * while the stored memory holds every prior turn. Dedupes consecutive
 * identical user turns so a retried run does not double-append.
 */
export async function appendSessionMemoryTurns(email: string, sessionId: string, turns: any[]): Promise<PersistResult> {
  if (!turns.length) {
    return { code: 0, data: null, message: 'Memory upserted' };
  }
  const session = await Session.findOne({ where: { id: sessionId, email } });
  if (!session) throw new PersistError(404, 'Session not found');

  const current: any[] = parseBlob(session.getDataValue('memory')) || [];
  const lastUser = [...current].reverse().find((m) => m?.role === 'user');
  const firstNewUser = turns.find((t) => t?.role === 'user');
  const duplicate =
    lastUser && firstNewUser &&
    String(lastUser.content ?? '') === String(firstNewUser.content ?? '');

  const next = duplicate ? [...current] : [...current, ...turns];
  await session.update({ memory: next });
  return { code: 0, data: null, message: 'Memory upserted' };
}


