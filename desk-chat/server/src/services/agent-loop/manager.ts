/**
 * Live run registry: one entry per in-flight agent loop, keyed by session.
 * Cancellation aborts the loop's signal; SSE subscribers attach per connection.
 * @module services/agent-loop/manager
 */

import { randomUUID } from 'node:crypto';
import { AgentLoop, type LoopHandle } from './loop';
import { SessionPersister } from './session-persist';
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
}

const runs = new Map<string, RunEntry>();
/** Last authenticated owner per sessionId (for cancel/trace when no live run). */
const sessionOwners = new Map<string, string>();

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

  // The background persister sees the same event stream as the SSE clients:
  // it maps events onto chat messages and persists them while the run lives,
  // independent of whether any frontend is attached.
  const persister = new SessionPersister({ sessionId, runId, email: userEmail, body });

  const emit = (event: AgentEvent) => {
    buffer.push(event);
    try {
      persister.consume(event);
    } catch (err: any) {
      // persistence must never break the loop or the stream
      console.warn('[agent-loop] persister consume failed:', err?.message ?? err);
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
  const promise = loop.run(body, abort.signal);

  const entry: RunEntry = {
    handle: { runId, promise, abort },
    settled: false,
    userEmail,
    buffer,
    subscribers,
    persister,
  };
  promise.catch(() => {}).finally(() => {
    entry.settled = true;
    // Terminal persist pass in case the run ended without loop.done.
    void persister.finalize();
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
    // 已记录 owner 的 run 只对 owner 可见；无 owner 的（本地 desk）任何人可见
    if (entry.userEmail && email && entry.userEmail !== email) continue;
    if (entry.userEmail && !email) continue;
    result.push({ sessionId, runId: entry.handle.runId });
  }
  return result;
}
