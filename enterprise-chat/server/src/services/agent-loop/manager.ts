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
}

const runs = new Map<string, RunEntry>();
/** Last authenticated owner per sessionId (for cancel/trace when no live run). */
const sessionOwners = new Map<string, string>();
/** Cross-instance channel unsubscribes per owned session (run-bus). */
const busCancelUnsubs = new Map<string, () => void>();
const busRespondUnsubs = new Map<string, () => void>();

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

  const subscribers = new Set<(event: AgentEvent) => void>();
  const buffer: AgentEvent[] = [];
  const runId = randomUUID();

  const emit = (event: AgentEvent) => {
    buffer.push(event);
    try {
      persister.consume(event);
    } catch (err: any) {
      // persistence must never break the loop or the stream
      console.warn('[agent-loop] persister consume failed:', err?.message ?? err);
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
  const persister = new SessionPersister({ sessionId, runId, email: userEmail, body });
  const promise = loop.run(body, abort.signal);

  const entry: RunEntry = {
    handle: { runId, promise, abort },
    settled: false,
    userEmail,
    persister,
    buffer,
    subscribers,
  };
  promise.catch(() => {}).finally(() => {
    entry.settled = true;
    // Terminal persist pass in case the run ended without loop.done.
    void persister.finalize();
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
