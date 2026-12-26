/**
 * Live run registry: one entry per in-flight agent loop, keyed by session.
 * Cancellation aborts the loop's signal; SSE subscribers attach per connection.
 * @module services/agent-loop/manager
 */

import { randomUUID } from 'node:crypto';
import { AgentLoop, type LoopHandle } from './loop';
import { SessionPersister } from './session-persist';
import { settleFrontendRequest } from './pending';
import * as runBus from './run-bus';
import { createSubRun, finishSubRun } from './sub-runs';
import type { AgentEvent, AgentRunBody } from './types';

interface RunEntry {
  handle: LoopHandle;
  settled: boolean;
  userEmail?: string;
  /** Background DB persister consuming the same event stream. */
  persister: SessionPersister;
  /** Events already emitted, so a reconnecting SSE subscriber can catch up. */
  buffer: AgentEvent[];
  subscribers: Set<(event: AgentEvent) => void>;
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
/** Cross-instance channel unsubscribes per owned session (run-bus). */
const busCancelUnsubs = new Map<string, () => void>();
const busRespondUnsubs = new Map<string, () => void>();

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
/** Grace before the first check: the parent's runBus registration is async. */
const SUB_ORPHAN_GRACE_MS = 30_000;

/**
 * Sub-run orphan watchdog: the parent run's registration is the child's
 * lease on life. When the parent disappears (instance crash / run settled
 * elsewhere) the child aborts itself — "主 Agent 负责子 run 的退出" (§6.3).
 * Cross-instance via lookupRun (runKey + owner alive check); local fallback
 * via the in-process runs map.
 */
function startOrphanWatcher(entry: RunEntry, body: AgentRunBody): NodeJS.Timeout {
  const timer = setInterval(() => {
    if (entry.settled) return;
    void (async () => {
      try {
        const alive = runBus.busEnabled()
          ? !!(await runBus.lookupRun(body.parentSessionId!, body.userEmail))
          : isRunning(body.parentSessionId!, body.userEmail).running;
        if (!alive) {
          console.warn(
            `[agent-loop] sub-run orphaned: child=${body.sessionId} parent=${body.parentSessionId} gone — aborting`,
          );
          entry.handle.abort.abort(new Error('parent run is gone (orphan reclaim)'));
        }
      } catch {
        /* bus degraded: keep the child running, next tick retries */
      }
    })();
  }, SUB_ORPHAN_CHECK_MS);
  timer.unref?.();
  // First check lands at +30s (the interval period), which doubles as the
  // grace window for the parent's fire-and-forget runBus registration.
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
  // No local run: it may live on another instance (sub-agent delegate child,
  // multi-instance move) — allow through; the bus lookup + owner-instance
  // pending map remain the gate. A local run with a DIFFERENT id is a
  // genuine mismatch and still rejected below.
  if (!entry) return true;
  if (entry.userEmail) {
    const email = normalizeEmail(userEmail);
    if (!email || entry.userEmail !== email) return false;
  }
  return entry.handle.runId === runId;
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
  // from it BEFORE enqueueing). Normal client runs keep the random uuid.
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
    // Multi-instance: mirror the event to Redis so other instances can replay
    // and subscribe (no-op when REDIS_URL is unset). Must never break the loop.
    void runBus.publishEvent(sessionId, event).catch(() => {});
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
    persister,
    buffer,
    subscribers,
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
      // fall back to the rendered child prompt for backwards compatibility
      // with any older caller that didn't set it.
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
    // Multi-instance: deregister the run; the Redis event buffer stays for
    // late re-attach replays.
    void runBus.settleRun(sessionId, runId).catch(() => {});
    busCancelUnsubs.get(sessionId)?.();
    busCancelUnsubs.delete(sessionId);
    busRespondUnsubs.get(sessionId)?.();
    busRespondUnsubs.delete(sessionId);
  });
  if (userEmail) {
    sessionOwners.set(sessionId, userEmail);
  }
  runs.set(sessionId, entry);
  // Multi-instance: publish the run registry entry and listen for cross-instance
  // cancel / frontend-tool answers routed to this owner instance.
  void runBus.registerRun(sessionId, runId, userEmail).catch(() => {});
  busCancelUnsubs.set(sessionId, runBus.onCancel(sessionId, () => {
    try {
      entry.handle.abort.abort(new Error('cancelled by user (via run bus)'));
    } catch { /* already settled */ }
  }));
  busRespondUnsubs.set(sessionId, runBus.onRespond(sessionId, (msg) => {
    try {
      settleFrontendRequest(sessionId, msg.runId, msg.callId, msg.content ?? '', msg.isError === true);
    } catch { /* ignore */ }
  }));
  return entry.handle;
}

/**
 * Subscribe to a session's live (and buffered) events; returns an unsubscribe fn.
 *
 * `fromSeq` 用于断线重连的增量补拉：只回放 `seq > fromSeq` 的事件。buffer 保留本次
 * run 的全部事件（不裁剪），客户端带上自己已见的最大 seq 即可无缝续流，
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

/** Like {@link isRunning}, but also consults the run bus (multi-instance). */
export async function isRunningAnywhere(sessionId: string, userEmail?: string): Promise<{ running: boolean; runId?: string }> {
  const local = isRunning(sessionId, userEmail);
  if (local.running) return local;
  if (!runBus.busEnabled()) return local;
  const remote = await runBus.lookupRun(sessionId, userEmail);
  return remote ? { running: true, runId: remote.runId } : { running: false };
}

/**
 * 服务端并发上限：每用户同时在跑的 run 数。0/负数 = 不限制（默认）。
 * 通过环境变量 AGENT_LOOP_MAX_CONCURRENT_RUNS_PER_USER 配置。
 */
export function getMaxRunsPerUser(): number {
  const raw = Number(process.env.AGENT_LOOP_MAX_CONCURRENT_RUNS_PER_USER ?? 0);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
}

/** 该用户在本实例的 live run 总数（可排除即将被新 run 取代的同一会话）。 */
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

/** 本实例全部 live runs（会话列表「运行中」标记的批量数据源）。 */
export function listRunningSessions(userEmail?: string): { sessionId: string; runId: string }[] {
  const email = normalizeEmail(userEmail);
  const result: { sessionId: string; runId: string }[] = [];
  for (const [sessionId, entry] of runs) {
    if (entry.settled) continue;
    // Sub-agent delegation: child sessions never appear as top-level conversation
    // entries — their status surfaces through the delegate card / agent_sub_runs.
    if (entry.runKind === 'sub' || isChildSessionId(sessionId)) continue;
    if (entry.userEmail && email && entry.userEmail !== email) continue;
    if (entry.userEmail && !email) continue;
    result.push({ sessionId, runId: entry.handle.runId });
  }
  return result;
}

/** 本实例 live run 总数（可排除指定会话）。 */
function countLocalRunningRuns(excludeSessionId?: string): number {
  let count = 0;
  for (const [sessionId, entry] of runs) {
    if (entry.settled || sessionId === excludeSessionId) continue;
    count += 1;
  }
  return count;
}

/** 全局（跨实例）live runs：本实例 ∪ Redis 索引，按 sessionId 去重；Redis 不可用时回落本实例。 */
export async function listRunningSessionsGlobal(userEmail?: string): Promise<{ sessionId: string; runId: string }[]> {
  const local = listRunningSessions(userEmail);
  if (!runBus.busEnabled()) return local;
  const globalRuns = await runBus.listGlobalRuns();
  if (!globalRuns) return local;
  const email = normalizeEmail(userEmail)?.toLowerCase();
  const merged = new Map<string, string>();
  for (const r of globalRuns) {
    // Sub-agent delegation: synthetic child sessions are not top-level entries.
    if (isChildSessionId(r.sessionId)) continue;
    const recEmail = r.email?.trim().toLowerCase();
    if (recEmail && email && recEmail !== email) continue;
    if (recEmail && !email) continue;
    merged.set(r.sessionId, r.runId);
  }
  // 本地记录优先（本实例状态最新）
  for (const r of local) merged.set(r.sessionId, r.runId);
  return [...merged.entries()].map(([sessionId, runId]) => ({ sessionId, runId }));
}

/**
 * 全局（跨实例）在跑数量。Redis 不可用/未配置时回落本实例并返回 scope='local'。
 * excludeSessionId 用于"同一会话的新 run 取代旧 run"时排除自身会话。
 */
export async function countRunningRunsGlobal(
  email?: string,
  excludeSessionId?: string,
): Promise<{ total: number; byUser: number; scope: 'global' | 'local' }> {
  const localFallback = () => ({
    total: countLocalRunningRuns(excludeSessionId),
    byUser: countRunningRunsByEmail(email, excludeSessionId),
    scope: 'local' as const,
  });
  if (!runBus.busEnabled()) return localFallback();
  const global = await runBus.countGlobalRuns(email);
  if (!global) return localFallback();
  let total = global.total;
  let byUser = global.byUser;
  if (excludeSessionId) {
    const existing = await runBus.lookupRun(excludeSessionId, email);
    if (existing) {
      total = Math.max(0, total - 1);
      byUser = Math.max(0, byUser - 1);
    }
  }
  return { total, byUser, scope: 'global' };
}

/** 管理端统计：全局在跑 run 数、活跃实例数，以及口径（global/local）。 */
export async function getGlobalRunStats(): Promise<{
  runningRuns: number;
  runningInstances: number;
  runtimeScope: 'global' | 'local';
}> {
  if (runBus.busEnabled()) {
    const globalRuns = await runBus.listGlobalRuns();
    if (globalRuns) {
      return {
        runningRuns: globalRuns.length,
        runningInstances: new Set(globalRuns.map((r) => r.instanceId)).size,
        runtimeScope: 'global',
      };
    }
  }
  const local = countLocalRunningRuns();
  return { runningRuns: local, runningInstances: local > 0 ? 1 : 0, runtimeScope: 'local' };
}

/**
 * Cancel locally when possible; otherwise ask the owner instance (via run bus)
 * to cancel. Returns true when the cancel was accepted or delegated.
 */
export async function cancelRunAnywhere(sessionId: string, userEmail?: string): Promise<boolean> {
  if (!verifySessionAccess(sessionId, userEmail)) return false;
  const local = cancelRun(sessionId, userEmail);
  if (local) return true;
  if (!runBus.busEnabled()) return false;
  const remote = await runBus.lookupRun(sessionId, userEmail);
  if (!remote) return false;
  await runBus.requestCancel(sessionId);
  return true;
}
