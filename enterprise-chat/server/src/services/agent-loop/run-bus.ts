/**
 * Redis-backed run bus for multi-instance deployment (design doc:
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
  }, HEARTBEAT_INTERVAL_MS);
  heartbeatTimer.unref?.();
}


/** Register a live run on this instance so other instances can route to it. */
export async function registerRun(sessionId: string, runId: string, email?: string): Promise<void> {
  const c = getPub();
  if (!c) return;
  try {
    ensureSubscriber();
    await c.set(runKey(sessionId), JSON.stringify({ runId, instanceId: INSTANCE_ID, email }), 'EX', RUN_TTL_SECONDS);
  } catch (err: any) {
    console.warn('[run-bus] registerRun failed (degraded):', err?.message ?? err);
  }
}

/** Remove the run registry entry when the run settles. Event buffer stays. */
export async function settleRun(sessionId: string, runId: string): Promise<void> {
  const c = getPub();
  if (!c) return;
  try {
    const raw = await c.get(runKey(sessionId));
    const rec: RunRecord | null = raw ? JSON.parse(raw) : null;
    if (!rec || rec.runId === runId) {
      await c.del(runKey(sessionId));
    }
  } catch (err: any) {
    console.warn('[run-bus] settleRun failed (degraded):', err?.message ?? err);
  }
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
