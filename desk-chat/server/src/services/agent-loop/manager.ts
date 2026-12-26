/**
 * Live run registry: one entry per in-flight agent loop, keyed by session.
 * Cancellation aborts the loop's signal; SSE subscribers attach per connection.
 * @module services/agent-loop/manager
 */

import { randomUUID } from 'node:crypto';
import { AgentLoop, type LoopHandle } from './loop';
import { SessionPersister } from './session-persist';
import { createSubRun, finishSubRun } from './sub-runs';
import type { AgentEvent, AgentRunBody } from './types';

interface RunEntry {
  handle: LoopHandle;
  settled: boolean;
  userEmail?: string;
  /** Events already emitted, so a reconnecting SSE subscriber can catch up. */
  buffer: AgentEvent[];
  subscribers: Set<(event: AgentEvent) => void>;
  /** Background DB persister consuming the same event stream. */
  persister: SessionPersister;
  /** Sub-agent delegation: 'sub' entries are delegated child runs on synthetic session ids. */
  runKind: 'main' | 'sub';
  /** Sub-run terminal outcome tracking (loop.done / fatal error / usage). */
  subOutcome?: {
    reason?: 'completed' | 'max-steps' | 'aborted';
    content: string;
    sawFatalError: boolean;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  /** Sub-run orphan watcher interval (parent liveness check). */
  orphanTimer?: NodeJS.Timeout;
}

const runs = new Map<string, RunEntry>();
/** Last authenticated owner per sessionId (for cancel/trace when no live run). */
const sessionOwners = new Map<string, string>();

/** Sub-agent delegation: synthetic child session id (design §4.1). */
export function childSessionIdFor(parentSessionId: string, childRunId: string): string {
  return `${parentSessionId}#sub-${childRunId.slice(0, 8)}`;
}

/** Is this a delegated child session id (naming-convention fallback check)? */
export function isChildSessionId(sessionId: string): boolean {
  return sessionId.includes('#sub-');
}

/** Orphan check interval for sub runs (design §6.3: every 30s). */
const SUB_ORPHAN_CHECK_MS = 30_000;

/**
 * Sub-run orphan watchdog: the parent run's liveness is the child's lease on
 * life. When the parent disappears (crash / run settled elsewhere) the child
 * aborts itself — "主 Agent 负责子 run 的退出" (§6.3). Desk edition: local
 * in-process check via the runs map (no cross-instance bus).
 */
function startOrphanWatcher(entry: RunEntry, body: AgentRunBody): NodeJS.Timeout {
  const timer = setInterval(() => {
    if (entry.settled) return;
    try {
      const alive = isRunning(body.parentSessionId!, body.userEmail).running;
      if (!alive) {
        console.warn(
          `[agent-loop] sub-run orphaned: child=${body.sessionId} parent=${body.parentSessionId} gone — aborting`,
        );
        entry.handle.abort.abort(new Error('parent run is gone (orphan reclaim)'));
      }
    } catch {
      /* keep the child running, next tick retries */
    }
  }, SUB_ORPHAN_CHECK_MS);
  timer.unref?.();
  // First check lands at +30s, doubling as a grace window for run startup.
  return timer;
}

function normalizeEmail(email?: string): string | undefined {
  const v = email?.trim();
  return v || undefined;
}

/**
 * When a session has a recorded owner, the caller must match. Sessions started
 * without userEmail (legacy local desk) skip the check.
 */
export function verifySessionAccess(sessionId: string, userEmail?: string): boolean {
  const owner = sessionOwners.get(sessionId);
  if (!owner) return true;
  const email = normalizeEmail(userEmail);
  if (!email) return false;
  return owner === email;
}

/** Live run must match runId; when the run recorded an owner, email must match. */
export function verifyRunAccess(sessionId: string, runId: string, userEmail?: string): boolean {
  const entry = runs.get(sessionId);
  if (!entry || entry.handle.runId !== runId) return false;
  if (entry.userEmail) {
    const email = normalizeEmail(userEmail);
    if (!email || entry.userEmail !== email) return false;
  }
  return true;
}

/** Start a loop for the session; one live run per session (previous is aborted). */
export function startRun(body: AgentRunBody): LoopHandle {
  const sessionId = body.sessionId;
  const userEmail = normalizeEmail(body.userEmail);
  const existing = runs.get(sessionId);
  if (existing && !existing.settled) {
    existing.handle.abort.abort(new Error('superseded by a new run'));
  }
  const runKind = body.runKind === 'sub' ? 'sub' : 'main';

  const subscribers = new Set<(event: AgentEvent) => void>();
  const buffer: AgentEvent[] = [];
  // Sub-agent delegation: the parent pre-allocates the child run id so the synthetic
  // sessionId formula is deterministic (the delegate tool derives childSessionId
  // from it BEFORE starting the child). Normal client runs keep the random uuid.
  const runId = typeof body.runId === 'string' && body.runId ? body.runId : randomUUID();

  const emit = (event: AgentEvent) => {
    buffer.push(event);
    // Sub-agent delegation (design §6.1): bridged child events (they carry
    // childSessionId) must NOT be consumed by the parent's SessionPersister
    // — the child session's own persister writes them into the child session
    // row; consuming here would pollute the parent conversation record.
    if (!(event as any).childSessionId) {
      try {
        persister.consume(event);
      } catch (err: any) {
        // persistence must never break the loop or the stream
        console.warn('[agent-loop] persister consume failed:', err?.message ?? err);
      }
    }
    for (const subscriber of subscribers) {
      try {
        subscriber(event);
      } catch {
        // a dead SSE connection must never break the loop
      }
    }
  };

  const abort = new AbortController();
  const loop = new AgentLoop(sessionId, emit, runId);
  // The background persister sees the same event stream as the SSE clients:
  // it maps events onto chat messages and persists them while the run lives,
  // independent of whether any frontend is attached.
  const persister = new SessionPersister({
    sessionId,
    runId,
    email: userEmail,
    body,
    // Sub-agent delegation: child sessions hang under the parent (conversation tree).
    ...(runKind === 'sub'
      ? { parentSessionId: body.parentSessionId, subAgent: body.subAgent }
      : {}),
  });
  const promise = loop.run(body, abort.signal);

  const entry: RunEntry = {
    handle: { runId, promise, abort },
    settled: false,
    userEmail,
    buffer,
    subscribers,
    persister,
    runKind,
    ...(runKind === 'sub'
      ? { subOutcome: { content: '', sawFatalError: false, promptTokens: 0, completionTokens: 0, totalTokens: 0 } }
      : {}),
  };
  if (runKind === 'sub') {
    // Track terminal outcome + usage so settle can write agent_sub_runs.
    const outcome = entry.subOutcome!;
    subscribers.add((event: AgentEvent) => {
      const p: any = event.payload ?? {};
      if (event.type === 'loop.done') {
        outcome.reason = p.reason;
        outcome.content = String(p.content ?? '');
      } else if (event.type === 'error' && p.fatal) {
        outcome.sawFatalError = true;
      } else if (event.type === 'usage') {
        outcome.promptTokens += Number(p.promptTokens ?? 0);
        outcome.completionTokens += Number(p.completionTokens ?? 0);
        outcome.totalTokens += Number(p.totalTokens ?? (Number(p.promptTokens ?? 0) + Number(p.completionTokens ?? 0)));
      }
    });
    void createSubRun({
      childSessionId: sessionId,
      email: userEmail ?? '',
      parentSessionId: body.parentSessionId ?? '',
      parentRunId: body.parentRunId ?? '',
      childRunId: runId,
      agent: body.subAgent ?? 'worker',
      // Prefer the bare delegated task (buildChildRunBody sets subTask);
      // fall back to the rendered child prompt for backwards compatibility.
      task: (body.subTask ?? String(body.messages?.at(-1)?.content ?? '')).slice(0, 2000),
    });
    entry.orphanTimer = startOrphanWatcher(entry, body);
  }
  promise.catch(() => {}).finally(() => {
    entry.settled = true;
    // Terminal persist pass in case the run ended without loop.done.
    void persister.finalize();
    if (entry.orphanTimer) clearInterval(entry.orphanTimer);
    // Sub-agent delegation: settle the agent_sub_runs index row.
    if (runKind === 'sub') {
      const outcome = entry.subOutcome ?? { reason: undefined, content: '', sawFatalError: true, promptTokens: 0, completionTokens: 0, totalTokens: 0 };
      const reason = outcome.reason;
      const status = outcome.sawFatalError
        ? 'error'
        : reason === 'completed'
          ? 'completed'
          : reason === 'max-steps'
            ? 'partial'
            : reason === 'aborted'
              ? 'cancelled'
              : 'error';
      void finishSubRun(sessionId, {
        status,
        summary: outcome.content || (status === 'cancelled' ? 'cancelled before completion' : undefined),
        usage: {
          promptTokens: outcome.promptTokens || undefined,
          completionTokens: outcome.completionTokens || undefined,
          totalTokens: outcome.totalTokens || undefined,
        },
      });
    }
  });
  if (userEmail) {
    sessionOwners.set(sessionId, userEmail);
  }
  runs.set(sessionId, entry);
  return entry.handle;
}

/**
 * Subscribe to a session's live (and buffered) events; returns an unsubscribe fn.
 *
 * `fromSeq` 用于断线重连的增量补拉：只回放 `seq > fromSeq` 的事件。buffer 保留本次
 * run 的全部事件（不裁剪），所以客户端带上自己已见的最大 seq 即可无缝续流，
 * 不会把已渲染过的事件重放一遍。不传则全量回放（首次进入会话重建视图）。
 */
export function subscribe(
  sessionId: string,
  onEvent: (event: AgentEvent) => void,
  opts?: { fromSeq?: number },
): () => void {
  const entry = runs.get(sessionId);
  if (!entry) return () => {};
  const fromSeq = opts?.fromSeq;
  const emit = fromSeq === undefined || !Number.isFinite(fromSeq)
    ? onEvent
    : (event: AgentEvent) => {
        if (typeof event.seq !== 'number' || event.seq > (fromSeq as number)) onEvent(event);
      };
  for (const event of entry.buffer) emit(event);
  entry.subscribers.add(emit);
  return () => entry.subscribers.delete(emit);
}

export function cancelRun(sessionId: string, userEmail?: string): boolean {
  if (!verifySessionAccess(sessionId, userEmail)) return false;
  const entry = runs.get(sessionId);
  if (!entry) return false;
  if (entry.userEmail && normalizeEmail(userEmail) && entry.userEmail !== normalizeEmail(userEmail)) {
    return false;
  }
  entry.handle.abort.abort(new Error('cancelled by user'));
  return true;
}

/** Whether a live (unsettled) run exists for the session, plus its run id. */
export function isRunning(sessionId: string, userEmail?: string): { running: boolean; runId?: string } {
  if (!verifySessionAccess(sessionId, userEmail)) return { running: false };
  const entry = runs.get(sessionId);
  if (!entry || entry.settled) return { running: false };
  if (entry.userEmail && normalizeEmail(userEmail) && entry.userEmail !== normalizeEmail(userEmail)) {
    return { running: false };
  }
  return { running: true, runId: entry.handle.runId };
}

/**
 * 服务端并发上限：每用户同时在跑的 run 数。0/负数 = 不限制（默认，桌面端
 * 单用户场景）。通过环境变量 AGENT_LOOP_MAX_CONCURRENT_RUNS_PER_USER 配置，
 * 服务器部署时可按需收紧。
 */
export function getMaxRunsPerUser(): number {
  const raw = Number(process.env.AGENT_LOOP_MAX_CONCURRENT_RUNS_PER_USER ?? 0);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
}

/** 该用户当前 live run 总数（可排除即将被新 run 取代的同一会话）。 */
export function countRunningRunsByEmail(email?: string, excludeSessionId?: string): number {
  const normalized = normalizeEmail(email);
  if (!normalized) return 0;
  let count = 0;
  for (const [sessionId, entry] of runs) {
    if (entry.settled || sessionId === excludeSessionId) continue;
    if (entry.userEmail === normalized) count += 1;
  }
  return count;
}

/** 当前实例全部 live runs（会话列表「运行中」标记的批量数据源）。 */
export function listRunningSessions(userEmail?: string): { sessionId: string; runId: string }[] {
  const email = normalizeEmail(userEmail);
  const result: { sessionId: string; runId: string }[] = [];
  for (const [sessionId, entry] of runs) {
    if (entry.settled) continue;
    // Sub-agent delegation: child sessions never appear as top-level conversation
    // entries — their status surfaces through the delegate card / agent_sub_runs.
    if (entry.runKind === 'sub' || isChildSessionId(sessionId)) continue;
    // 已记录 owner 的 run 只对 owner 可见；无 owner 的（本地 desk）任何人可见
    if (entry.userEmail && email && entry.userEmail !== email) continue;
    if (entry.userEmail && !email) continue;
    result.push({ sessionId, runId: entry.handle.runId });
  }
  return result;
}
