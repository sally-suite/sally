/**
 * Delegate job queue (design docs/agent-loop-sub-agent-delegate-design.md §4.2/§4.3):
 * a single Redis Stream `agentloop:delegate:queue` drained by a consumer group
 * spanning every instance. Local-first placement keeps most jobs in-process;
 * overflow jobs land here so delegate load spreads across instances.
 *
 * Failure semantics (§4.4): NO retries. A crashed worker's entries go stale in
 * the pending list; XAUTOCLAIM hands them to a healthy instance, which checks
 * `lookupRun(childSessionId)`: alive → ack only (someone else runs it), dead →
 * synthesize the terminal event back to the parent and mark the sub run failed.
 * @module services/agent-loop/delegate-queue
 */

import * as runBus from './run-bus';
import { getRedis } from './run-bus';
import { startRun } from './manager';
import { childBodyFromJob } from './sub-agents';
import { finishSubRun } from './sub-runs';
import type { AgentEvent, DelegateJob } from './types';

const STREAM_KEY = 'agentloop:delegate:queue';
const GROUP_NAME = 'delegate-workers';
/** Consumer name: one per instance (entries land in this instance's PEL). */
const CONSUMER_NAME = runBus.INSTANCE_ID;
/** Pending entries idle longer than this are claimable by other instances. */
const CLAIM_MIN_IDLE_MS = 60_000;
/** How often the claimer sweeps the group's pending list. */
const CLAIM_SWEEP_MS = 30_000;
/** Max jobs per XREADGROUP pull. */
const READ_BATCH = 5;

let consumerStarted = false;

/** Enqueue one delegate job for cross-instance pickup (no-op when bus disabled). */
export async function enqueueDelegateJob(job: DelegateJob): Promise<string | null> {
  const c = getRedis();
  if (!c) return null;
  const id = await c.xadd(STREAM_KEY, '*', 'job', JSON.stringify(job));
  return id;
}

/** Start the background consumer (idempotent; no-op without REDIS_URL). */
export function startDelegateQueueConsumer(): void {
  if (consumerStarted || !runBus.busEnabled()) return;
  consumerStarted = true;
  void ensureGroup();
  void readLoop();
  void claimLoop();
}

async function ensureGroup(): Promise<void> {
  const c = getRedis();
  if (!c) return;
  try {
    await c.xgroup('CREATE', STREAM_KEY, GROUP_NAME, '$', 'MKSTREAM');
  } catch (err: any) {
    // BUSYGROUP: the group already exists (another boot created it) — fine.
    if (!String(err?.message ?? '').includes('BUSYGROUP')) {
      console.warn('[delegate-queue] xgroup create failed:', err?.message ?? err);
    }
  }
}

/** Deliver a NEW job (from XREADGROUP) — start the child run locally. */
async function processJob(job: DelegateJob): Promise<void> {
  const running = await runBus.lookupRun(job.childSessionId, job.userEmail);
  if (running) {
    // Another instance already started this child (redelivery race): never
    // double-start — the existing run keeps ownership.
    console.log(`[delegate-queue] job for ${job.childSessionId} already running — skipping`);
    return;
  }
  const body = childBodyFromJob(job);
  startRun(body);
  console.log(
    `[delegate-queue] child run started: child=${job.childSessionId} agent=${job.agent} parent=${job.parentSessionId}`,
  );
}

/**
 * Deliver a CLAIMED (stale pending) job — the original worker is presumed
 * dead. Never re-run: the child either runs elsewhere (ack and leave it be)
 * or is gone — synthesize its terminal event so the parent's join resolves.
 */
async function processClaimedJob(job: DelegateJob): Promise<void> {
  const running = await runBus.lookupRun(job.childSessionId, job.userEmail);
  if (running) {
    console.log(`[delegate-queue] claimed job ${job.childSessionId} still running elsewhere — leaving it`);
    return;
  }
  console.warn(`[delegate-queue] claimed job ${job.childSessionId} is dead — synthesizing terminal event`);
  const synthetic: AgentEvent = {
    seq: Number.MAX_SAFE_INTEGER,
    sessionId: job.childSessionId,
    runId: job.childRunId,
    ts: new Date().toISOString(),
    type: 'loop.done',
    payload: {
      reason: 'aborted',
      steps: 0,
      content: '',
      msgId: undefined,
      noticeMsgId: undefined,
    },
    parentRunId: job.parentRunId,
    depth: job.depth,
  };
  await runBus.publishExternalEvent(job.childSessionId, synthetic);
  await finishSubRun(job.childSessionId, {
    status: 'error',
    summary: 'sub-agent worker instance died before completion',
  });
}

async function readLoop(): Promise<void> {
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const c = getRedis();
    if (!c) return;
    try {
      const res = await c.xreadgroup(
        'GROUP', GROUP_NAME, CONSUMER_NAME,
        'COUNT', String(READ_BATCH),
        'BLOCK', '5000',
        'STREAMS', STREAM_KEY, '>',
      ) as any[] | null;
      if (!res) continue;
      for (const [, entries] of res) {
        for (const [entryId, fields] of (entries as any[]) ?? []) {
          const raw = (fields as string[])[1];
          let job: DelegateJob | null = null;
          try {
            job = JSON.parse(raw) as DelegateJob;
          } catch {
            // Malformed entry: ack it away.
          }
          if (!job) {
            await safeXack(entryId);
            continue;
          }
          try {
            await processJob(job);
          } catch (err: any) {
            console.warn('[delegate-queue] process failed:', err?.message ?? err);
          }
          await safeXack(entryId);
        }
      }
    } catch (err: any) {
      // Redis drop / NOGROUP (stream pruned): recreate the group and retry.
      if (String(err?.message ?? '').includes('NOGROUP')) {
        await ensureGroup();
      } else {
        console.warn('[delegate-queue] xreadgroup failed:', err?.message ?? err);
        await sleep(3000);
      }
    }
  }
}

async function claimLoop(): Promise<void> {
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const c = getRedis();
    if (!c) return;
    try {
      // XAUTOCLAIM claims up to COUNT stale entries; cursor advances.
      const res = await c.xautoclaim(
        STREAM_KEY, GROUP_NAME, CONSUMER_NAME,
        String(CLAIM_MIN_IDLE_MS), '0-0', 'COUNT', String(READ_BATCH),
      ) as any;
      const entries = res?.[1] ?? res?.entries ?? [];
      for (const [entryId, fields] of (entries as any[]) ?? []) {
        const raw = (fields as string[])?.[1];
        let job: DelegateJob | null = null;
        try {
          job = JSON.parse(raw) as DelegateJob;
        } catch {
          // malformed — ack away
        }
        if (job) {
          try {
            await processClaimedJob(job);
          } catch (err: any) {
            console.warn('[delegate-queue] claim process failed:', err?.message ?? err);
          }
        }
        await safeXack(entryId);
      }
      // Idled entries fully processed (`justid` form returns [cursor, null]).
      const cursor = res?.[0];
      if (cursor === '0-0' && (!entries || !entries.length)) {
        await sleep(CLAIM_SWEEP_MS);
      } else {
        await sleep(1000);
      }
    } catch (err: any) {
      console.warn('[delegate-queue] xautoclaim failed:', err?.message ?? err);
      await sleep(CLAIM_SWEEP_MS);
    }
  }
}

async function safeXack(entryId: string): Promise<void> {
  try {
    await getRedis()?.xack(STREAM_KEY, GROUP_NAME, entryId);
  } catch {
    /* ack retries next claim sweep */
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
