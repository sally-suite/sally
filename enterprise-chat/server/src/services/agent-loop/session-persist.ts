/**
 * Background session persister for the server-side agent loop.
 *
 * Consumes the run's AgentEvent stream (same events the SSE clients see) and
 * maps them onto frontend `IChatMessage` shapes, persisting them through the
 * shared history persistence primitives (`services/history/persist`). The
 * server is the single writer for the duration of a run, so a user who
 * switches conversations mid-run never loses the produced content, and a
 * re-attaching client merges by the message ids the loop allocates.
 *
 * The mapping mirrors `plugins/sally-chat` `runServerAgentLoop`: one text
 * bubble per assistant output segment (closed by a tool call), one tool card
 * per call updated in place by its result, ui.card notices as markdown text,
 * and a final memory turn (user + assistant with the per-turn tool log).
 * @module services/agent-loop/session-persist
 */

import { randomUUID } from 'crypto';
import type { AgentEvent, AgentRunBody } from './types';
import {
  saveSessionRecord,
  upsertSessionMessages,
  appendSessionMemoryTurns,
  saveSessionTree,
} from '../history/persist';

const FLUSH_DEBOUNCE_MS = 400;

/** A plain serializable chat message matching the frontend IChatMessage shape. */
type PersistMessage = {
  _id: string;
  type: string;
  content?: string;
  text?: string;
  role: string;
  position: 'left' | 'right';
  mentions?: string[];
  from?: { name: string };
  createdAt?: number;
  tool?: {
    status: 'running' | 'success' | 'failed';
    name: string;
    args?: string;
    summary?: string;
    result?: string;
    durationMs?: number;
  };
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    calls: number;
    cacheReadTokens?: number;
  };
  /**
   * 可还原的服务端卡片（如审批卡）：服务端只持久化序列化数据（registry
   * 名 + props），前端恢复会话时经 card-registry 重新渲染为交互卡。live
   * 卡片消息带 React 元素、不可序列化，不走这里。
   */
  serverCard?: { name: string; data?: Record<string, unknown> };
};

/** One-line summary of tool arguments for the collapsed tool row. */
function summarizeToolArgs(name: string, argsRaw: string): string {
  try {
    const args = typeof argsRaw === 'string' ? JSON.parse(argsRaw || '{}') : argsRaw;
    if (args && typeof args === 'object') {
      const keys = Object.keys(args);
      if (!keys.length) return name;
      const first = keys.find((k) => typeof args[k] === 'string' && args[k]);
      if (first) {
        return `${name}: ${String(args[first]).replace(/\s+/g, ' ').slice(0, 120)}`;
      }
      // No string-valued arg (e.g. delegate's tasks array): String() on an
      // array/object renders "[object Object],[object Object]" — show a
      // compact JSON snippet instead.
      return `${name}: ${JSON.stringify(args).replace(/\s+/g, ' ').slice(0, 120)}`;
    }
  } catch {
    // fall through to raw truncation
  }
  return `${name}: ${String(argsRaw ?? '').slice(0, 120)}`;
}

export interface SessionPersisterOptions {
  sessionId: string;
  runId: string;
  /** Authenticated owner email; persistence is scoped to this user's rows. */
  email?: string;
  body: AgentRunBody;
  /**
   * Sub-agent delegation: the parent session this child session hangs under. When
   * set, the session row is written with parentSessionId and agent
   * `sally:delegate:<subAgent>` so the conversation tree can pick it up.
   */
  parentSessionId?: string;
  /** Sub-agent preset name (explore/worker) for the child session row. */
  subAgent?: string;
}

export class SessionPersister {
  private readonly sessionId: string;
  private readonly runId: string;
  private readonly email?: string;
  private readonly body: AgentRunBody;
  private readonly parentSessionId?: string;
  private readonly subAgent?: string;

  /** Run-produced messages in order (the user turn first when provided). */
  private messages: PersistMessage[] = [];
  private byId = new Map<string, PersistMessage>();
  private dirty = false;
  private flushTimer: NodeJS.Timeout | undefined;
  private finalized = false;

  // Text-bubble state (mirrors the frontend plugin's textId/textBuffer).
  private textId: string | null = null;
  private textBuffer = '';
  // Tool cards open this run: callId → message id.
  private toolCards = new Map<string, string>();
  // Compact per-turn tool log recorded into memory with the final answer.
  private toolLog: string[] = [];
  private logIndex = new Map<string, number>();
  private turnUsage: NonNullable<PersistMessage['usage']> | undefined;
  private userMessage: PersistMessage | undefined;

  constructor(opts: SessionPersisterOptions) {
    this.sessionId = opts.sessionId;
    this.runId = opts.runId;
    this.email = opts.email;
    this.body = opts.body;
    this.parentSessionId = opts.parentSessionId;
    this.subAgent = opts.subAgent;
  }

  private log(...args: any[]): void {
    console.warn('[agent-loop:persist]', ...args);
  }

  private makeMessage(partial: Omit<PersistMessage, '_id'> & { _id: string }): PersistMessage {
    const msg: PersistMessage = {
      mentions: [],
      createdAt: Date.now(),
      ...partial,
    };
    if (!this.byId.has(msg._id)) {
      this.messages.push(msg);
      this.byId.set(msg._id, msg);
      this.dirty = true;
    }
    return msg;
  }

  /** Reconstruct the user turn when the client did not send `userMessage`. */
  private fallbackUserMessage(): PersistMessage {
    const lastUser = [...(this.body.messages ?? [])].reverse().find((m) => m.role === 'user');
    return this.makeMessage({
      _id: `user-${this.runId.slice(0, 8)}`,
      type: 'text',
      content: String(lastUser?.content ?? ''),
      text: String(lastUser?.content ?? ''),
      role: 'user',
      position: 'right',
      from: { name: 'User' },
    });
  }

  /** Run-start bootstrap: persist the user turn + metadata (agent/model/input). */
  private async bootstrap(): Promise<void> {
    const um: any = this.body.userMessage;
    if (um && um._id != null) {
      this.userMessage = this.makeMessage({
        _id: String(um._id),
        type: um.type || 'text',
        content: um.content ?? '',
        text: um.text,
        role: um.role || 'user',
        position: um.position || 'right',
        from: um.from,
        mentions: um.mentions,
        createdAt: um.createdAt,
      });
    } else {
      this.userMessage = this.fallbackUserMessage();
    }

    if (!this.email) return; // legacy local desk without auth — nothing to scope to

    try {
      const lastUser = [...(this.body.messages ?? [])].reverse().find((m) => m.role === 'user');
      await saveSessionRecord(this.email, {
        id: this.sessionId,
        agent: this.subAgent ? `sally:delegate:${this.subAgent}` : 'sally',
        model: this.body.model || '',
        input: String(this.userMessage.content ?? lastUser?.content ?? ''),
        // Metadata-only: heavy fields preserved server-side for existing rows.
        messages: [],
        memory: [],
        projectId: this.body.projectId,
        // Sub-agent delegation: hang the child session under its parent (tree).
        ...(this.parentSessionId ? { parentSessionId: this.parentSessionId } : {}),
      });
      await upsertSessionMessages(this.email, this.sessionId, [this.userMessage as any]);
    } catch (err: any) {
      this.log('bootstrap failed:', err?.message ?? err);
    }
  }

  /** Schedule a debounced flush of all run messages (idempotent upserts). */
  private scheduleFlush(): void {
    this.dirty = true;
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = undefined;
      void this.flush();
    }, FLUSH_DEBOUNCE_MS);
  }

  /** Write all run messages now. Safe to call repeatedly (idempotent upserts). */
  async flush(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = undefined;
    }
    if (!this.email || !this.dirty) return;
    this.dirty = false;
    try {
      await upsertSessionMessages(this.email, this.sessionId, this.messages as any[]);
    } catch (err: any) {
      this.dirty = true; // retry on the next flush
      this.log('flush failed:', err?.message ?? err);
    }
  }

  /**
   * Map one AgentEvent onto persisted messages (mirror of the frontend
   * plugin's runServerAgentLoop onEvent handler).
   */
  consume(event: AgentEvent): void {
    if (this.finalized) return;
    switch (event.type) {
      case 'run.start': {
        void this.bootstrap();
        break;
      }
      case 'message.delta':
      case 'message.complete': {
        const p: any = event.payload ?? {};
        const msgId = p.msgId;
        if (!msgId) break;
        if (event.type === 'message.delta') {
          this.textBuffer += p.delta ?? '';
        } else if (p.content) {
          this.textBuffer = p.content;
        }
        if (this.textId === msgId) {
          const msg = this.byId.get(msgId);
          if (msg && this.textBuffer.trim()) {
            msg.content = this.textBuffer;
            msg.text = this.textBuffer;
            this.dirty = true;
          }
        } else {
          this.textId = msgId;
          if (this.textBuffer.trim()) {
            this.makeMessage({
              _id: msgId,
              type: 'text',
              content: this.textBuffer,
              text: this.textBuffer,
              role: 'assistant',
              position: 'left',
              from: { name: 'Sally' },
            });
          }
        }
        this.scheduleFlush();
        break;
      }
      case 'tool.call': {
        const p: any = event.payload ?? {};
        // Close the pre-tool text bubble (mirrors the plugin's textId reset).
        this.textId = null;
        this.textBuffer = '';
        if (p.msgId) {
          this.makeMessage({
            _id: String(p.msgId),
            type: 'tool',
            content: '',
            role: 'assistant',
            position: 'left',
            from: { name: 'Sally' },
            tool: {
              status: 'running',
              name: p.name,
              args: p.arguments,
              summary: summarizeToolArgs(p.name, String(p.arguments ?? '')),
            },
          });
          this.toolCards.set(p.callId, String(p.msgId));
          this.toolLog.push(`${p.name}(${String(p.arguments ?? '').slice(0, 200)})`);
          this.logIndex.set(p.callId, this.toolLog.length - 1);
          this.scheduleFlush();
        }
        break;
      }
      case 'tool.result': {
        const p: any = event.payload ?? {};
        const msgId = this.toolCards.get(p.callId);
        if (msgId) {
          const msg = this.byId.get(msgId);
          if (msg?.tool) {
            msg.tool.status = p.isError ? 'failed' : 'success';
            msg.tool.result = String(p.content ?? '');
            msg.tool.durationMs = p.durationMs;
            // Sub-agent delegation: the live UI folds child progress into the
            // delegate card's summary ("delegate: N/N sub-agents finished"),
            // but child events never reach this persister (manager filters
            // them out) — recompute the same form from the delegate result so
            // a restored card doesn't fall back to the raw-args summary.
            if (!p.isError && p.name === 'delegate') {
              try {
                const results = JSON.parse(String(p.content ?? ''))?.results;
                if (Array.isArray(results) && results.length) {
                  const failed = results.filter((r: any) => r?.status === 'error').length;
                  msg.tool.summary = `delegate: ${results.length}/${results.length} sub-agent${results.length > 1 ? 's' : ''} finished${failed ? ` (${failed} failed)` : ''}`;
                }
              } catch { /* not the settled results payload — keep the args summary */ }
            }
            this.dirty = true;
          }
        }
        const idx = this.logIndex.get(p.callId);
        if (idx !== undefined) {
          this.toolLog[idx] += ` → ${p.isError ? 'ERROR' : 'ok'}: ${String(p.content ?? '').replace(/\s+/g, ' ').slice(0, 300)}`;
        }
        this.scheduleFlush();
        break;
      }
      case 'approval.request': {
        const p: any = event.payload ?? {};
        const callId = String(p.callId ?? '');
        if (!callId) break;
        // 审批卡持久化（serverCard 元数据 + 可序列化 props）：切换会话/
        // 刷新后恢复的会话经 card-registry 还原为交互卡——run 此刻可能仍
        // 暂停等待 /respond，用户必须还能点。_id 与前端 live 渲染一致
        // （approval-<callId>），重入全量回放按 id 幂等去重。
        this.makeMessage({
          _id: `approval-${callId}`,
          type: 'card',
          content: '',
          serverCard: {
            name: 'shell_approval',
            data: {
              sessionId: event.sessionId,
              runId: event.runId,
              callId,
              toolName: String(p.tool ?? 'shell'),
              command: String(p.command ?? ''),
              cwd: String(p.cwd ?? ''),
              reason: String(p.reason ?? ''),
              risk: String(p.risk ?? ''),
              prefixes: Array.isArray(p.prefixes) ? p.prefixes.map((x: any) => String(x)) : [],
              browserAction: typeof p.browserAction === 'string' ? p.browserAction : undefined,
              browserUrl: typeof p.browserUrl === 'string' ? p.browserUrl : undefined,
              browserSensitive: p.browserSensitive === true,
            },
          },
          role: 'assistant',
          position: 'left',
          from: { name: 'Sally' },
        });
        this.scheduleFlush();
        break;
      }
      case 'approval.decision': {
        const p: any = event.payload ?? {};
        const msg = this.byId.get(`approval-${String(p.callId ?? '')}`);
        if (msg?.serverCard) {
          // 决策结果写回卡片数据：恢复的视图直接显示已批准/已拒绝终态，
          // 不再渲染可点击按钮（/respond 已结算，重复点击无效）。超时与
          // abort 也走本事件（normalize 为 reject），卡片终态不会缺失。
          msg.serverCard.data = {
            ...msg.serverCard.data,
            decision: p.decision === 'reject' ? 'rejected' : 'allowed',
          };
          this.dirty = true;
          this.scheduleFlush();
        }
        break;
      }
      case 'ui.card': {
        const p: any = event.payload ?? {};
        if (p.msgId) {
          // Same fallback rendering the frontend uses when no card component
          // is registered: a markdown notice with the card payload.
          this.makeMessage({
            _id: String(p.msgId),
            type: 'text',
            content: `*[card: ${p.card}]* ${p.title || ''}\n\`\`\`json\n${JSON.stringify(p.data, null, 2).slice(0, 1000)}\n\`\`\``,
            text: '',
            role: 'assistant',
            position: 'left',
            from: { name: 'Sally' },
          });
          this.scheduleFlush();
        }
        break;
      }
      case 'error': {
        const message = String((event.payload as any)?.message ?? 'unknown');
        this.makeMessage({
          _id: `notice-${this.runId.slice(0, 8)}-err-${++SessionPersister.noticeSeq}`,
          type: 'text',
          content: `Agent error: ${message}`,
          text: '',
          role: 'assistant',
          position: 'left',
          from: { name: 'Sally' },
        });
        this.scheduleFlush();
        break;
      }
      case 'usage': {
        const p: any = event.payload ?? {};
        const promptTokens = Number(p.promptTokens ?? 0);
        const completionTokens = Number(p.completionTokens ?? 0);
        const total = Number(p.totalTokens ?? promptTokens + completionTokens);
        if (!this.turnUsage) {
          this.turnUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0, calls: 0 };
        }
        this.turnUsage.promptTokens += promptTokens;
        this.turnUsage.completionTokens += completionTokens;
        this.turnUsage.totalTokens += total;
        this.turnUsage.calls += 1;
        if (p.cacheReadTokens !== undefined) {
          this.turnUsage.cacheReadTokens = (this.turnUsage.cacheReadTokens ?? 0) + Number(p.cacheReadTokens);
        }
        break;
      }
      case 'loop.done': {
        const p: any = event.payload ?? {};
        if ((p.reason === 'completed' || p.reason === 'max-steps') && p.content) {
          this.textBuffer = p.content;
          if (p.msgId && this.byId.has(String(p.msgId))) {
            const msg = this.byId.get(String(p.msgId))!;
            msg.content = this.textBuffer;
            msg.text = this.textBuffer;
            this.dirty = true;
          } else if (this.textBuffer.trim()) {
            this.makeMessage({
              _id: String(p.msgId || `msg-${this.runId.slice(0, 8)}-final`),
              type: 'text',
              content: this.textBuffer,
              text: this.textBuffer,
              role: 'assistant',
              position: 'left',
              from: { name: 'Sally' },
            });
          }
          if (p.reason === 'max-steps') {
            this.makeMessage({
              _id: String(p.noticeMsgId || `notice-${this.runId.slice(0, 8)}-steps-${++SessionPersister.noticeSeq}`),
              type: 'text',
              content: 'Reached the per-task step limit; above is a summary of the progress so far.\n<mdflow>?[▶ Continue this task//continue]',
              text: '',
              role: 'assistant',
              position: 'left',
              from: { name: 'Sally' },
            });
          }
        } else if (p.reason !== 'completed') {
          this.makeMessage({
            _id: String(p.noticeMsgId || `notice-${this.runId.slice(0, 8)}-stop-${++SessionPersister.noticeSeq}`),
            type: 'text',
            content: `Agent stopped: ${String(p.reason)}`,
            text: '',
            role: 'assistant',
            position: 'left',
            from: { name: 'Sally' },
          });
        }
        // Attach the turn's usage to the final assistant bubble.
        if (this.turnUsage && this.textId && this.byId.has(this.textId)) {
          this.byId.get(this.textId)!.usage = { ...this.turnUsage };
          this.dirty = true;
        }
        void this.finalize();
        break;
      }
      default:
        break;
    }
  }

  private static noticeSeq = 0;

  /**
   * Append this run's produced messages to the client-provided tree snapshot
   * (turn node = treeTurnId) and save the tree, mirroring what the client's
   * appendToCurrentTurn + finishTurn would have done. This is what keeps delegate
   * branches and server-written rows visible after restoreTree() when the run
   * finished with no client attached (design doc §4.2 树快照).
   */
  private async persistTree(): Promise<void> {
    const snapRaw = this.body.treeSnapshot;
    const turnId = this.body.treeTurnId;
    if (!snapRaw || !turnId) return;
    try {
      const snap = JSON.parse(JSON.stringify(snapRaw));
      const nodes: Record<string, any> = snap.nodes ?? {};
      let turn = nodes[String(turnId)];
      if (!turn || turn.kind !== 'turn') {
        // Client state lagged (the user turn was appended right before the run
        // started, so the snapshot may not contain it yet): rebuild the turn
        // node the client's startTurn would have created, consuming the
        // placeholder child of the active node.
        const active = snap.activeNodeId ? nodes[snap.activeNodeId] : null;
        if (!active) return;
        turn = {
          id: String(turnId),
          kind: 'turn',
          parentId: active.id,
          children: [],
          msgIds: [],
          memoryKeys: [],
          summary: '',
          createdAt: Date.now(),
        };
        const phIdx = (active.children ?? []).findIndex((cid: string) => nodes[cid]?.kind === 'placeholder');
        if (phIdx >= 0) active.children[phIdx] = turn.id;
        else active.children.push(turn.id);
        nodes[turn.id] = turn;
        snap.activeNodeId = turn.id;
        snap.currentTurnId = null;
      }
      // The user turn message is referenced first.
      const userId = this.userMessage?._id != null ? String(this.userMessage._id) : null;
      if (userId && !turn.msgIds.includes(userId)) turn.msgIds.unshift(userId);
      // Append this run's produced messages (everything but the user turn).
      for (const m of this.messages) {
        const id = String(m._id);
        if (id !== userId && !turn.msgIds.includes(id)) turn.msgIds.push(id);
      }
      // Summary mirrors appendToCurrentTurn: user head → latest reply head.
      const userSum = String(this.userMessage?.content ?? '').substring(0, 30);
      const reply = this.textBuffer.trim() && this.textBuffer.trim() !== '(tool-only turn)'
        ? this.textBuffer
        : '';
      if (reply) {
        const replySum = reply.substring(0, 80);
        turn.summary = userSum
          ? `${userSum} → ${replySum}${reply.length > 80 ? '…' : ''}`
          : replySum;
      }
      // Mirror finishTurn: a fresh placeholder under the turn, now active.
      const phId = randomUUID();
      nodes[phId] = {
        id: phId,
        kind: 'placeholder',
        parentId: turn.id,
        children: [],
        msgIds: [],
        memoryKeys: [],
        summary: '',
        createdAt: Date.now(),
      };
      turn.children.push(phId);
      snap.activeNodeId = phId;
      snap.currentTurnId = null;
      await saveSessionTree(this.email!, this.sessionId, snap);
    } catch (err: any) {
      this.log('tree save failed:', err?.message ?? err);
    }
  }

  /** Terminal write: settle in-flight tools, final flush + memory turn append. Never throws. */
  async finalize(): Promise<void> {
    if (this.finalized) return;
    this.finalized = true;
    // Settle tools that were still executing when the run ended (abort,
    // cancellation, fatal error): without this their rows stay in 'running'
    // forever and the restored conversation shows perpetual spinners.
    for (const m of this.messages) {
      if (m.tool?.status === 'running') {
        m.tool.status = 'failed';
        m.tool.result = 'Agent stopped before this tool finished.';
        this.dirty = true;
      }
    }
    await this.flush();
    if (!this.email) return;
    await this.persistTree();
    try {
      const userContent = String(this.userMessage?.content ?? '');
      const turns: any[] = [{ role: 'user', content: userContent }];
      if (this.textBuffer.trim() && this.textBuffer.trim() !== '(tool-only turn)') {
        const memoryContent = this.toolLog.length > 0
          ? `${this.textBuffer}\n\n[Tool calls this turn]\n${this.toolLog.join('\n')}`
          : this.textBuffer;
        turns.push({ role: 'assistant', content: memoryContent });
      }
      await appendSessionMemoryTurns(this.email, this.sessionId, turns);
    } catch (err: any) {
      this.log('memory append failed:', err?.message ?? err);
    }
  }
}

