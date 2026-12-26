/**
 * In-process session persistence primitives for the enterprise split-table
 * schema, shared by routes/history.ts and the agent-loop background persister
 * (services/agent-loop/session-persist.ts).
 *
 * Semantics mirror the frontend `session-sync-core` protocol: idempotent
 * message upserts keyed by client `_id` (msgId column + unique index),
 * replace-style memory/tree writes. All split-table writes run in one
 * transaction per call so the read path sees consistent data.
 * @module services/history/persist
 */

import { Op } from 'sequelize';
import sequelize from '../../models/db';
import Session from '../../models/sessions';
import SessionMessage from '../../models/session_messages';
import SessionMemory from '../../models/session_memory';
import SessionTree from '../../models/session_trees';

export interface PersistResult {
  code: number;
  data: any;
  message: string;
}

export class PersistError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

/** Normalize a client message into a session_messages row shape. */
const toMessageRow = (sessionId: string, m: any, seq: number) => ({
  sessionId,
  msgId: m._id != null ? String(m._id) : null,
  seq,
  role: m.role || null,
  type: m.type || null,
  content: m,
  sender: m.from ?? null,
  mentions: m.mentions ?? null,
  context: typeof m.context === 'string' ? m.context : null,
  contextItems: m.contextItems ?? null,
  tool: m.tool ?? null,
  position: m.position ?? null,
  isDeleted: false,
});

/** 过滤不可序列化的 live 卡片消息（React 元素内容）；带 serverCard 元数据
 *  的可还原卡片（如服务端持久化的审批卡）放行——恢复会话时要靠它重新渲染。 */
const isPersistableMessage = (m: any) =>
  m && (m.type !== 'card' || m.serverCard);

/** Bulk-create messages; on unique (session_id, msg_id) conflict, refresh the row. */
const upsertMessageRows = (sessionId: string, rows: any[], transaction?: any) =>
  SessionMessage.bulkCreate(rows, {
    transaction,
    // `seq` is intentionally NOT updated on conflict: a re-upsert of an
    // existing message (client incremental sync, server background persister,
    // re-attach flush) must keep its original position. New rows get seq from
    // the MAX(seq)+1 continuation at insert time.
    updateOnDuplicate: ['role', 'type', 'content', 'sender', 'mentions', 'context', 'contextItems', 'tool', 'position', 'isDeleted', 'updatedAt'],
  });

/**
 * Create/update a session row. Mirrors POST /save_session: metadata always,
 * plus the heavy payload into the split tables when one is supplied (legacy
 * full-blob clients). Metadata-only saves leave messages/memory/tree intact.
 */
export async function saveSessionRecord(email: string, sessionData: any): Promise<PersistResult> {
  const existing = await Session.findByPk(sessionData.id);
  const record: any = {
    id: sessionData.id,
    email,
    agent: sessionData.agent || '',
    model: sessionData.model || '',
    input: sessionData.input || '',
    messages: sessionData.messages || [],
    memory: sessionData.memory || [],
    images: sessionData.images || null,
    tasks: sessionData.tasks || [],
    projectId: sessionData.projectId !== undefined && sessionData.projectId !== null ? sessionData.projectId : null,
    docType: sessionData.docType !== undefined ? sessionData.docType : (existing?.getDataValue('docType') ?? null),
    docId: sessionData.docId !== undefined ? sessionData.docId : (existing?.getDataValue('docId') ?? null),
    docName: sessionData.docName !== undefined ? sessionData.docName : (existing?.getDataValue('docName') ?? null),
    pinned: sessionData.pinned !== undefined ? sessionData.pinned : (existing?.getDataValue('pinned') || false),
    tree: sessionData.tree || null,
    source: sessionData.source || existing?.getDataValue('source') || 'chat',
    // Sub-agent delegation: child sessions carry their parent session id (NULL =
    // top-level). Preserved on metadata-only re-saves.
    parentSessionId: sessionData.parentSessionId !== undefined
      ? sessionData.parentSessionId
      : (existing?.getDataValue('parentSessionId') ?? null),
  };
  if (existing) {
    record.createdAt = existing.getDataValue('createdAt');
  }

  const incomingMessages = (sessionData.messages || []).filter(isPersistableMessage);
  const incomingMemory = sessionData.memory || [];
  const hasHeavyPayload = incomingMessages.length > 0 || incomingMemory.length > 0 || sessionData.tree;

  // Metadata-only writes must not touch the split tables (and must not blank
  // the legacy JSON columns a not-yet-migrated reader may still use).
  if (!hasHeavyPayload && existing) {
    record.messages = existing.getDataValue('messages') ?? [];
    record.memory = existing.getDataValue('memory') ?? [];
  }

  await sequelize.transaction(async (t) => {
    await Session.upsert(record, { transaction: t });

    if (hasHeavyPayload) {
      await SessionMessage.destroy({ where: { sessionId: sessionData.id }, transaction: t });
      if (incomingMessages.length) {
        await upsertMessageRows(
          sessionData.id,
          incomingMessages.map((m: any, idx: number) => toMessageRow(sessionData.id, m, idx)),
          t
        );
      }
      await SessionMemory.destroy({ where: { sessionId: sessionData.id }, transaction: t });
      if (incomingMemory.length) {
        await SessionMemory.bulkCreate(
          incomingMemory.map((m: any, idx: number) => ({
            sessionId: sessionData.id,
            memoryKey: m.key != null ? String(m.key) : `idx_${idx}`,
            value: m,
            seq: idx,
          })),
          { transaction: t }
        );
      }
      if (sessionData.tree) {
        await SessionTree.upsert({ sessionId: sessionData.id, tree: sessionData.tree }, { transaction: t });
      }
    }
  });

  return { code: 0, data: record, message: existing ? 'Session updated' : 'Session created' };
}

/** Full split sync: metadata + messages + memory + tree, replacing content. */
export async function syncSessionRecord(email: string, sessionData: any): Promise<PersistResult> {
  const id = sessionData.id;
  const existing = await Session.findByPk(id);
  const record: any = {
    id,
    email,
    agent: sessionData.agent || '',
    model: sessionData.model || '',
    input: sessionData.input || '',
    messages: [],
    memory: [],
    images: null,
    tasks: sessionData.tasks || [],
    projectId: sessionData.projectId !== undefined && sessionData.projectId !== null ? sessionData.projectId : null,
    docType: sessionData.docType !== undefined ? sessionData.docType : (existing?.getDataValue('docType') ?? null),
    docId: sessionData.docId !== undefined ? sessionData.docId : (existing?.getDataValue('docId') ?? null),
    docName: sessionData.docName !== undefined ? sessionData.docName : (existing?.getDataValue('docName') ?? null),
    pinned: sessionData.pinned !== undefined ? sessionData.pinned : (existing?.getDataValue('pinned') || false),
    tree: null,
    source: sessionData.source || existing?.getDataValue('source') || 'chat',
  };
  if (existing) {
    record.createdAt = existing.getDataValue('createdAt');
  }

  const messages = (sessionData.messages || []).filter(isPersistableMessage);
  const memory = sessionData.memory || [];

  await sequelize.transaction(async (t) => {
    await Session.upsert(record, { transaction: t });

    await SessionMessage.destroy({ where: { sessionId: id }, transaction: t });
    if (messages.length) {
      await upsertMessageRows(
        id,
        messages.map((m: any, idx: number) => toMessageRow(id, m, idx)),
        t
      );
    }

    await SessionMemory.destroy({ where: { sessionId: id }, transaction: t });
    if (memory.length) {
      await SessionMemory.bulkCreate(
        memory.map((m: any, idx: number) => ({
          sessionId: id,
          memoryKey: m.key != null ? String(m.key) : `idx_${idx}`,
          value: m,
          seq: idx,
        })),
        { transaction: t }
      );
    }

    await SessionTree.destroy({ where: { sessionId: id }, transaction: t });
    if (sessionData.tree) {
      await SessionTree.create({ sessionId: id, tree: sessionData.tree }, { transaction: t });
    }
  });

  return { code: 0, data: { id }, message: existing ? 'Session updated' : 'Session created' };
}

/** Append/upsert messages, merge by client `_id`; appends after the last seq. */
export async function upsertSessionMessages(email: string, sessionId: string, incoming: any[]): Promise<PersistResult> {
  const list = (incoming || []).filter(isPersistableMessage);
  if (!list.length) {
    return { code: 0, data: { sessionId }, message: 'Messages upserted' };
  }
  const exists = await Session.findOne({ where: { id: sessionId, email } });
  if (!exists) throw new PersistError(404, 'Session not found');

  await sequelize.transaction(async (t) => {
    const ref = await Session.findOne({
      where: { id: sessionId, email },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!ref) {
      throw Object.assign(new Error('Session not found'), { statusCode: 404 });
    }
    const last = await SessionMessage.findOne({
      where: { sessionId },
      order: [['seq', 'DESC']],
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    let base = last ? Number(last.getDataValue('seq')) + 1 : 0;
    await upsertMessageRows(
      sessionId,
      list.map((m: any) => toMessageRow(sessionId, m, base++)),
      t
    );
  });
  return { code: 0, data: { sessionId }, message: 'Messages upserted' };
}

/** Remove one message by its client `_id`. */
export async function deleteSessionMessage(email: string, sessionId: string, id: string): Promise<PersistResult> {
  const exists = await Session.findOne({ where: { id: sessionId, email } });
  if (!exists) throw new PersistError(404, 'Session not found');

  await SessionMessage.destroy({
    where: {
      sessionId,
      [Op.or]: [
        { msgId: String(id) },
        { msgId: null, content: { _id: id } },
      ],
    } as any,
  });
  return { code: 0, data: null, message: 'Message deleted' };
}

/** Replace memory for a session. */
export async function upsertSessionMemory(email: string, sessionId: string, memory: any[]): Promise<PersistResult> {
  const exists = await Session.findOne({ where: { id: sessionId, email } });
  if (!exists) throw new PersistError(404, 'Session not found');

  await SessionMemory.destroy({ where: { sessionId } });
  const list = memory || [];
  if (list.length) {
    await SessionMemory.bulkCreate(
      list.map((m: any, idx: number) => ({
        sessionId,
        memoryKey: m.key != null ? String(m.key) : `idx_${idx}`,
        value: m,
        seq: idx,
      }))
    );
  }
  return { code: 0, data: null, message: 'Memory upserted' };
}

/** Upsert the conversation tree. */
export async function saveSessionTree(email: string, sessionId: string, tree: any): Promise<PersistResult> {
  const exists = await Session.findOne({ where: { id: sessionId, email } });
  if (!exists) throw new PersistError(404, 'Session not found');

  await SessionTree.upsert({ sessionId, tree: tree || null });
  return { code: 0, data: null, message: 'Tree saved' };
}

/**
 * Append conversation turns (role messages) to the session's existing memory
 * without replacing it. Dedupes consecutive identical user turns so a retried
 * run does not double-append.
 */
export async function appendSessionMemoryTurns(email: string, sessionId: string, turns: any[]): Promise<PersistResult> {
  if (!turns.length) {
    return { code: 0, data: null, message: 'Memory upserted' };
  }
  const exists = await Session.findOne({ where: { id: sessionId, email } });
  if (!exists) throw new PersistError(404, 'Session not found');

  const rows = await SessionMemory.findAll({ where: { sessionId }, order: [['seq', 'ASC']] });
  const current = rows.map((r) => r.getDataValue('value')).filter(Boolean);
  const lastUser = [...current].reverse().find((m) => m?.role === 'user');
  const firstNewUser = turns.find((t) => t?.role === 'user');
  const duplicate =
    lastUser && firstNewUser &&
    String(lastUser.content ?? '') === String(firstNewUser.content ?? '');

  const next = duplicate ? [...current] : [...current, ...turns];
  await upsertSessionMemory(email, sessionId, next);
  return { code: 0, data: null, message: 'Memory upserted' };
}

