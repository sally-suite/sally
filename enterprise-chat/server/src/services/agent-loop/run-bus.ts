/**
 * Redis-backed run bus for multi-instance deployment (design doc:
 * enterprise-chat/docs/agent-loop-global-run-stats-design.md, and
 * docs/agent-loop-multi-instance.md). When REDIS_URL is unset the bus is
 * disabled and every operation degrades to a no-op, preserving the exact
 * single-instance behaviour.
 * @module services/agent-loop/run-bus
 */
import Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import type { AgentEvent } from './types.js';

const REDIS_URL = process.env.REDIS_URL || '';
export const busEnabled = (): boolean => !!REDIS_URL;

export const INSTANCE_ID = randomUUID();

const RUN_TTL_SECONDS = 2 * 60 * 60; // run registry entry
const BUFFER_MAX = 5000; // replayed events per session
const BUFFER_TTL_SECONDS = 60 * 60; // event list retention after the run ends
const ALIVE_TTL_SECONDS = 20;
const HEARTBEAT_INTERVAL_MS = 7000;
/** 全局 live run 索引成员的过期时长（心跳周期的约 4 倍，容忍偶发丢心跳）。 */
const LIVE_TTL_MS = 30_000;
const LIVE_KEY = 'agentloop:runs:live';

const runKey = (sessionId: string) => `agentloop:run:${sessionId}`;
const eventsKey = (sessionId: string) => `agentloop:events:${sessionId}`;
const chEvents = (sessionId: string) => `agentloop:ch:events:${sessionId}`;
const chCancel = (sessionId: string) => `agentloop:ch:cancel:${sessionId}`;
const chRespond = (sessionId: string) => `agentloop:ch:respond:${sessionId}`;

interface RunRecord {
  runId: string;
  instanceId: string;
  email?: string;
}

let pub: Redis | null = null;
let sub: Redis | null = null;
let heartbeatTimer: NodeJS.Timeout | null = null;

/** 本实例登记的 live runs（sessionId → run 信息），用于心跳刷新全局索引与结算清理。 */
const trackedRuns = new Map<string, { runId: string; email?: string }>();

/** 全局索引成员：run|<instanceId>|<sessionId>|<runId>|<email>，可确定性重建。 */
function liveMember(sessionId: string, runId: string, email?: string): string {
  return ['run', INSTANCE_ID, sessionId, runId, email ? encodeURIComponent(email) : ''].join('|');
}

/** Local listeners registered by the owner instance. */
const localEventListeners = new Map<string, Set<(event: AgentEvent) => void>>();
const localCancelListeners = new Map<string, Set<() => void>>();
const localRespondListeners = new Map<string, Set<(msg: RespondMessage) => void>>();

export interface RespondMessage {
  sessionId: string;
  runId: string;
  callId: string;
  content: string;
  isError: boolean;
  fromInstance?: string;
}

function getPub(): Redis | null {
  if (!REDIS_URL) return null;
  if (!pub) {
    pub = new Redis(REDIS_URL, {
      lazyConnect: false,
      maxRetriesPerRequest: 1,
      retryStrategy: (times) => Math.min(times * 500, 5000),
    });
    pub.on('error', (err) => console.warn('[run-bus] redis pub error:', err?.message ?? err));
  }
  return pub;
}

/**
 * Shared Redis client for sibling modules (delegate queue) so the whole agent-loop
 * bus rides one connection. Null when the bus is disabled.
 */
export function getRedis(): Redis | null {
  return getPub();
}

function ensureSubscriber(): void {
  if (!REDIS_URL || sub) return;
  sub = new Redis(REDIS_URL, { maxRetriesPerRequest: 1 });
  sub.on('error', (err) => console.warn('[run-bus] redis sub error:', err?.message ?? err));

  const dispatch = (channel: string, raw: string) => {
    let msg: any;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    // Ignore our own publications (psubscribe delivers them back to us).
    if (msg?.fromInstance === INSTANCE_ID) return;
    if (channel.startsWith('agentloop:ch:events:')) {
      const sessionId = channel.slice('agentloop:ch:events:'.length);
      localEventListeners.get(sessionId)?.forEach((fn) => {
        try { fn(msg.event as AgentEvent); } catch { /* dead SSE must not break us */ }
      });
    } else if (channel.startsWith('agentloop:ch:cancel:')) {
      const sessionId = channel.slice('agentloop:ch:cancel:'.length);
      localCancelListeners.get(sessionId)?.forEach((fn) => {
        try { fn(); } catch { /* ignore */ }
      });
    } else if (channel.startsWith('agentloop:ch:respond:')) {
      const sessionId = channel.slice('agentloop:ch:respond:'.length);
      localRespondListeners.get(sessionId)?.forEach((fn) => {
        try { fn(msg as RespondMessage); } catch { /* ignore */ }
      });
    }
  };

  sub.psubscribe('agentloop:ch:events:*', 'agentloop:ch:cancel:*', 'agentloop:ch:respond:*').catch((err) =>
    console.warn('[run-bus] psubscribe failed:', err?.message ?? err),
  );
  sub.on('pmessage', (_pattern, channel, raw) => dispatch(channel, raw));

  heartbeatTimer = setInterval(() => {
    const c = getPub();
    if (!c) return;
    c.set(`agentloop:alive:${INSTANCE_ID}`, '1', 'EX', ALIVE_TTL_SECONDS).catch(() => {});
    // 刷新本实例 live run 在全局索引中的过期时间（实例崩溃后不再刷新，30s 内被惰性 GC 回收）
    if (trackedRuns.size) {
      const score = Date.now() + LIVE_TTL_MS;
      const pipeline = c.pipeline();
      for (const [sessionId, info] of trackedRuns) {
        pipeline.zadd(LIVE_KEY, score, liveMember(sessionId, info.runId, info.email));
        // 续 runKey TTL（设计修订：不续期会让长 run > 2h 后 lookupRun 返回 null，
        // 存活的子 run 被孤儿回收误杀、跨实例取消路由失效）。
        pipeline.expire(runKey(sessionId), RUN_TTL_SECONDS);
      }
      pipeline.exec().catch(() => {});
    }
  }, HEARTBEAT_INTERVAL_MS);
  heartbeatTimer.unref?.();
}


/** Register a live run on this instance so other instances can route to it. */
export async function registerRun(sessionId: string, runId: string, email?: string): Promise<void> {
  const c = getPub();
  if (!c) return;
  // 先同步登记跟踪表，确保 settleRun 在 await 期间也能清理掉本项（避免竞态残留）
  trackedRuns.set(sessionId, { runId, email });
  try {
    ensureSubscriber();
    await c.set(runKey(sessionId), JSON.stringify({ runId, instanceId: INSTANCE_ID, email }), 'EX', RUN_TTL_SECONDS);
    if (trackedRuns.get(sessionId)?.runId !== runId) {
      // 注册完成前 run 已结算：回滚刚写入的注册表项，不再进入全局索引
      const raw = await c.get(runKey(sessionId));
      const rec: RunRecord | null = raw ? JSON.parse(raw) : null;
      if (rec?.runId === runId) await c.del(runKey(sessionId));
      return;
    }
    await c.zadd(LIVE_KEY, Date.now() + LIVE_TTL_MS, liveMember(sessionId, runId, email));
  } catch (err: any) {
    console.warn('[run-bus] registerRun failed (degraded):', err?.message ?? err);
  }
}

/** Remove the run registry entry when the run settles. Event buffer stays. */
export async function settleRun(sessionId: string, runId: string): Promise<void> {
  const tracked = trackedRuns.get(sessionId);
  // 仅当本会话仍是这条 run 时才移出本实例跟踪表（避免"新 run 取代旧 run"时误删新记录）
  if (tracked && tracked.runId === runId) trackedRuns.delete(sessionId);
  const c = getPub();
  if (!c) return;

  try {
    const raw = await c.get(runKey(sessionId));
    const rec: RunRecord | null = raw ? JSON.parse(raw) : null;
    if (!rec || rec.runId === runId) {
      await c.del(runKey(sessionId));
    }
    // 成员带 runId，按自身成员移除是安全的，不会误删同会话新 run 的索引
    await c.zrem(LIVE_KEY, liveMember(sessionId, runId, tracked?.email));
  } catch (err: any) {
    console.warn('[run-bus] settleRun failed (degraded):', err?.message ?? err);
  }
}

export interface GlobalRun {
  sessionId: string;
  runId: string;
  instanceId: string;
  email?: string;
}

/**
 * 全局 live runs（跨实例）。读时先用 ZREMRANGEBYSCORE 惰性回收过期成员（崩溃实例残渣），
 * 再按 sessionId 去重（保留 score 最大者，应对死实例旧成员与同会话新成员短暂共存）。
 * Redis 未配置或调用失败返回 null —— 由调用方回落到本实例计数。
 */
export async function listGlobalRuns(): Promise<GlobalRun[] | null> {
  const c = getPub();
  if (!c) return null;
  try {
    const now = Date.now();
    await c.zremrangebyscore(LIVE_KEY, '-inf', now);
    const raws = await c.zrange(LIVE_KEY, 0, '-1', 'WITHSCORES');
    const bySession = new Map<string, { run: GlobalRun; score: number }>();
    for (let i = 0; i + 1 < raws.length; i += 2) {
      const member = raws[i];
      const score = Number(raws[i + 1]);
      const parts = member.split('|');
      if (parts.length < 5 || parts[0] !== 'run') continue;
      const [, instanceId, sessionId, runId, rawEmail] = parts;
      if (!instanceId || !sessionId || !runId) continue;
      let email: string | undefined;
      try {
        email = rawEmail ? decodeURIComponent(rawEmail) : undefined;
      } catch {
        continue;
      }
      const prev = bySession.get(sessionId);
      if (!prev || score > prev.score) {
        bySession.set(sessionId, { run: { sessionId, runId, instanceId, email }, score });
      }
    }
    return [...bySession.values()].map((v) => v.run);
  } catch (err: any) {
    console.warn('[run-bus] listGlobalRuns failed (degraded):', err?.message ?? err);
    return null;
  }
}

/** 全局在跑数量：total 为全局总数，byUser 为该 email 的数量。失败返回 null。 */
export async function countGlobalRuns(email?: string): Promise<{ total: number; byUser: number } | null> {
  const runs = await listGlobalRuns();
  if (!runs) return null;
  const normalized = email?.trim().toLowerCase();
  return {
    total: runs.length,
    byUser: normalized ? runs.filter((r) => r.email?.trim().toLowerCase() === normalized).length : 0,
  };
}

/** Publish one loop event: append to the replay buffer and notify subscribers. */
export async function publishEvent(sessionId: string, event: AgentEvent): Promise<void> {
  const c = getPub();
  if (!c) return;
  try {
    await c.lpush(eventsKey(sessionId), JSON.stringify({ fromInstance: INSTANCE_ID, event }));
    await c.ltrim(eventsKey(sessionId), 0, BUFFER_MAX - 1);
    await c.expire(eventsKey(sessionId), BUFFER_TTL_SECONDS);
    await c.publish(chEvents(sessionId), JSON.stringify({ fromInstance: INSTANCE_ID, event }));
  } catch (err: any) {
    console.warn('[run-bus] publishEvent failed (degraded):', err?.message ?? err);
  }
}

/**
 * Publish an event on BEHALF of a run owned by another (dead) instance —
 * used by the delegate-queue claimer to synthesize the terminal `loop.done` of a
 * child run whose worker died (design §4.4: 标记 failed 回传父，绝不重跑).
 * Uses a neutral fromInstance so EVERY instance (including this one)
 * receives it through psubscribe — publishEvent would filter it locally.
 */
export async function publishExternalEvent(sessionId: string, event: AgentEvent): Promise<void> {
  const c = getPub();
  if (!c) return;
  const fromInstance = `delegate-claim:${randomUUID()}`;
  try {
    await c.lpush(eventsKey(sessionId), JSON.stringify({ fromInstance, event }));
    await c.ltrim(eventsKey(sessionId), 0, BUFFER_MAX - 1);
    await c.expire(eventsKey(sessionId), BUFFER_TTL_SECONDS);
    await c.publish(chEvents(sessionId), JSON.stringify({ fromInstance, event }));
  } catch (err: any) {
    console.warn('[run-bus] publishExternalEvent failed (degraded):', err?.message ?? err);
  }
}

/** Cross-instance cancel: ask the owner instance to abort its run. */
export async function requestCancel(sessionId: string): Promise<void> {
  const c = getPub();
  if (!c) return;
  try {
    await c.publish(chCancel(sessionId), JSON.stringify({ fromInstance: INSTANCE_ID }));
  } catch (err: any) {
    console.warn('[run-bus] requestCancel failed (degraded):', err?.message ?? err);
  }
}

/** Cross-instance frontend tool answer: ask the owner instance to settle it. */
export async function requestRespond(msg: Omit<RespondMessage, 'fromInstance'>): Promise<void> {
  const c = getPub();
  if (!c) return;
  try {
    await c.publish(chRespond(msg.sessionId), JSON.stringify({ ...msg, fromInstance: INSTANCE_ID }));
  } catch (err: any) {
    console.warn('[run-bus] requestRespond failed (degraded):', err?.message ?? err);
  }
}

/** Look up a run registered by any (alive) instance. */
export async function lookupRun(sessionId: string, userEmail?: string): Promise<{ runId: string } | null> {
  const c = getPub();
  if (!c) return null;
  try {
    const raw = await c.get(runKey(sessionId));
    if (!raw) return null;
    const rec: RunRecord = JSON.parse(raw);
    // The owner must still be alive; otherwise treat the run as dead.
    const alive = await c.exists(`agentloop:alive:${rec.instanceId}`);
    if (!alive) {
      await c.del(runKey(sessionId)).catch(() => {});
      return null;
    }
    const email = userEmail ? userEmail.trim().toLowerCase() : '';
    if (rec.email && email && rec.email !== email) return null;
    return { runId: rec.runId };
  } catch (err: any) {
    console.warn('[run-bus] lookupRun failed (degraded):', err?.message ?? err);
    return null;
  }
}

/** Fetch the replay buffer for a session (oldest first). */
export async function readBuffer(sessionId: string): Promise<AgentEvent[]> {
  const c = getPub();
  if (!c) return [];
  try {
    const raws = await c.lrange(eventsKey(sessionId), 0, -1); // newest first
    const events: AgentEvent[] = [];
    for (let i = raws.length - 1; i >= 0; i--) {
      try {
        const parsed = JSON.parse(raws[i]);
        events.push(parsed.event);
      } catch { /* skip malformed */ }
    }
    return events;
  } catch (err: any) {
    console.warn('[run-bus] readBuffer failed (degraded):', err?.message ?? err);
    return [];
  }
}

/** Owner instance: listen for cross-instance cancel for this session. */
export function onCancel(sessionId: string, fn: () => void): () => void {
  if (!REDIS_URL) return () => {};
  ensureSubscriber();
  let set = localCancelListeners.get(sessionId);
  if (!set) { set = new Set(); localCancelListeners.set(sessionId, set); }
  set.add(fn);
  return () => { set!.delete(fn); if (!set!.size) localCancelListeners.delete(sessionId); };
}

/** Owner instance: listen for cross-instance frontend tool answers. */
export function onRespond(sessionId: string, fn: (msg: RespondMessage) => void): () => void {
  if (!REDIS_URL) return () => {};
  ensureSubscriber();
  let set = localRespondListeners.get(sessionId);
  if (!set) { set = new Set(); localRespondListeners.set(sessionId, set); }
  set.add(fn);
  return () => { set!.delete(fn); if (!set!.size) localRespondListeners.delete(sessionId); };
}

/** Any instance: listen for live events of a session (after replaying buffer). */
export function onEvent(sessionId: string, fn: (event: AgentEvent) => void): () => void {
  if (!REDIS_URL) return () => {};
  ensureSubscriber();
  let set = localEventListeners.get(sessionId);
  if (!set) { set = new Set(); localEventListeners.set(sessionId, set); }
  set.add(fn);
  return () => { set!.delete(fn); if (!set!.size) localEventListeners.delete(sessionId); };
}
