/**
 * Per-document chat thread: persisted in DB + in-memory SSE fanout.
 */
import { Op } from 'sequelize';
import DocumentThreadMessage from '../models/document_thread_messages';

export interface DocumentThreadMessage {
  seq: number;
  browserSessionId: string;
  authorEmail: string;
  message: Record<string, unknown>;
  createdAt: number;
}

export type DocumentThreadEvent =
  | { type: 'thread.message'; data: DocumentThreadMessage }
  | {
      type: 'agent.start';
      data: {
        executorSessionId: string;
        executorEmail: string;
        messageId?: string;
        projectId: number;
        filePath: string;
      };
    }
  | {
      type: 'permission.change';
      data: {
        projectId: number;
        filePath: string;
        permissionEpoch: number;
        reason: 'link_disabled' | 'guest_revoked';
        guestEmail?: string;
      };
    };

type Subscriber = (event: DocumentThreadEvent) => void;

interface ThreadState {
  subscribers: Set<Subscriber>;
}

const MAX_MESSAGES = 500;
/** Default page size when client requests `tail` / `beforeSeq` pagination. */
export const DOCUMENT_THREAD_PAGE_LIMIT = 80;
const threads = new Map<string, ThreadState>();

export function documentThreadKey(projectId: number, filePath: string): string {
  return `${projectId}:${filePath}`;
}

function parseKey(key: string): { projectId: number; filePath: string } {
  const idx = key.indexOf(':');
  const projectId = Number(key.slice(0, idx));
  const filePath = key.slice(idx + 1);
  return { projectId, filePath };
}

function getOrCreateThread(key: string): ThreadState {
  let state = threads.get(key);
  if (!state) {
    state = { subscribers: new Set() };
    threads.set(key, state);
  }
  return state;
}

function emit(state: ThreadState, event: DocumentThreadEvent): void {
  for (const sub of state.subscribers) {
    try {
      sub(event);
    } catch {
      // ignore subscriber errors
    }
  }
}

function rowToMessage(row: {
  seq: number;
  browserSessionId: string;
  authorEmail: string;
  message: Record<string, unknown>;
  createdAt?: Date;
}): DocumentThreadMessage {
  return {
    seq: row.seq,
    browserSessionId: row.browserSessionId,
    authorEmail: row.authorEmail,
    message: row.message,
    createdAt: row.createdAt ? row.createdAt.getTime() : Date.now(),
  };
}

export async function listDocumentThreadMessages(
  key: string,
  sinceSeq = 0,
): Promise<DocumentThreadMessage[]> {
  const { projectId, filePath } = parseKey(key);
  try {
    const rows = await DocumentThreadMessage.findAll({
      where: {
        projectId,
        filePath,
        seq: { [Op.gt]: sinceSeq },
      },
      order: [['seq', 'ASC']],
      limit: MAX_MESSAGES,
    });
    return rows.map((r) =>
      rowToMessage({
        seq: r.seq,
        browserSessionId: r.browserSessionId,
        authorEmail: r.authorEmail,
        message: r.message as Record<string, unknown>,
        createdAt: r.createdAt,
      }),
    );
  } catch (err: any) {
    const msg = String(err?.parent?.message || err?.message || '');
    if (msg.includes('document_thread_messages')) {
      return [];
    }
    throw err;
  }
}

/**
 * Load a window of thread messages ending before `beforeSeq` (exclusive).
 * Returns rows in ascending seq order. `hasMore` if older rows exist.
 */
export async function listDocumentThreadMessagesBefore(
  key: string,
  beforeSeq: number | undefined,
  limit = DOCUMENT_THREAD_PAGE_LIMIT,
): Promise<{ messages: DocumentThreadMessage[]; hasMore: boolean }> {
  const { projectId, filePath } = parseKey(key);
  const take = Math.min(Math.max(1, limit), MAX_MESSAGES);
  try {
    const where: Record<string, unknown> = { projectId, filePath };
    if (beforeSeq != null && Number.isFinite(beforeSeq) && beforeSeq > 0) {
      where.seq = { [Op.lt]: beforeSeq };
    }
    const rows = await DocumentThreadMessage.findAll({
      where,
      order: [['seq', 'DESC']],
      limit: take + 1,
    });
    const hasMore = rows.length > take;
    const slice = rows.slice(0, take).reverse();
    return {
      messages: slice.map((r) =>
        rowToMessage({
          seq: r.seq,
          browserSessionId: r.browserSessionId,
          authorEmail: r.authorEmail,
          message: r.message as Record<string, unknown>,
          createdAt: r.createdAt,
        }),
      ),
      hasMore,
    };
  } catch (err: any) {
    const msg = String(err?.parent?.message || err?.message || '');
    if (msg.includes('document_thread_messages')) {
      return { messages: [], hasMore: false };
    }
    throw err;
  }
}

export async function upsertDocumentThreadMessage(
  key: string,
  input: {
    browserSessionId: string;
    authorEmail: string;
    message: Record<string, unknown>;
  },
): Promise<DocumentThreadMessage> {
  const { projectId, filePath } = parseKey(key);
  const msgId = String(input.message._id || input.message.id || '');
  if (!msgId) {
    throw new Error('message._id required for document thread');
  }

  const state = getOrCreateThread(key);

  try {
    const existing = await DocumentThreadMessage.findOne({
      where: { projectId, filePath, msgId },
    });
    if (existing) {
      const sameSession = existing.browserSessionId === input.browserSessionId;
      if (!sameSession) {
        // Stale tab or wrong client — do not overwrite author or message body.
        return rowToMessage({
          seq: existing.seq,
          browserSessionId: existing.browserSessionId,
          authorEmail: existing.authorEmail,
          message: existing.message as Record<string, unknown>,
          createdAt: existing.createdAt,
        });
      }
      await existing.update({
        message: input.message,
        browserSessionId: input.browserSessionId,
        authorEmail: input.authorEmail,
      });
      const row = rowToMessage({
        seq: existing.seq,
        browserSessionId: input.browserSessionId,
        authorEmail: input.authorEmail,
        message: input.message,
        createdAt: existing.createdAt,
      });
      const event: DocumentThreadEvent = { type: 'thread.message', data: row };
      emit(state, event);
      return row;
    }

    const maxSeq =
      (await DocumentThreadMessage.max('seq', {
        where: { projectId, filePath },
      })) || 0;
    const seq = Number(maxSeq) + 1;

    const created = await DocumentThreadMessage.create({
      projectId,
      filePath,
      seq,
      msgId,
      browserSessionId: input.browserSessionId,
      authorEmail: input.authorEmail,
      message: input.message,
    });

    const row = rowToMessage({
      seq: created.seq,
      browserSessionId: created.browserSessionId,
      authorEmail: created.authorEmail,
      message: created.message as Record<string, unknown>,
      createdAt: created.createdAt,
    });

    const event: DocumentThreadEvent = { type: 'thread.message', data: row };
    emit(state, event);
    return row;
  } catch (err: any) {
    const msg = String(err?.parent?.message || err?.message || '');
    if (msg.includes('document_thread_messages')) {
      throw new Error('Document thread storage unavailable — run database migration');
    }
    throw err;
  }
}

/** @deprecated Use upsertDocumentThreadMessage */
export const appendDocumentThreadMessage = upsertDocumentThreadMessage;

export function publishDocumentAgentStart(
  key: string,
  data: {
    executorSessionId: string;
    executorEmail: string;
    messageId?: string;
    projectId: number;
    filePath: string;
  },
): void {
  const state = getOrCreateThread(key);
  emit(state, { type: 'agent.start', data });
}

export function publishDocumentPermissionChange(
  projectId: number,
  filePath: string,
  data: {
    permissionEpoch: number;
    reason: 'link_disabled' | 'guest_revoked';
    guestEmail?: string;
  },
): void {
  const key = documentThreadKey(projectId, filePath);
  const state = getOrCreateThread(key);
  emit(state, {
    type: 'permission.change',
    data: { projectId, filePath, ...data },
  });
}

export function subscribeDocumentThread(key: string, subscriber: Subscriber): () => void {
  const state = getOrCreateThread(key);
  state.subscribers.add(subscriber);
  return () => {
    state.subscribers.delete(subscriber);
  };
}
