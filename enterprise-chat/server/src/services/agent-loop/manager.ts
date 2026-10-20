/**
 * Live run registry: one entry per in-flight agent loop, keyed by session.
 * Cancellation aborts the loop's signal; SSE subscribers attach per connection.
 * @module services/agent-loop/manager
 */

import { randomUUID } from 'node:crypto';
import { AgentLoop, type LoopHandle } from './loop';
import type { AgentEvent, AgentRunBody } from './types';

interface RunEntry {
  handle: LoopHandle;
  settled: boolean;
  userEmail?: string;
  /** Events already emitted, so a reconnecting SSE subscriber can catch up. */
  buffer: AgentEvent[];
  subscribers: Set<(event: AgentEvent) => void>;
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

  const emit = (event: AgentEvent) => {
    buffer.push(event);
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
  };
  promise.catch(() => {}).finally(() => { entry.settled = true; });
  if (userEmail) {
    sessionOwners.set(sessionId, userEmail);
  }
  runs.set(sessionId, entry);
  return entry.handle;
}

/** Subscribe to a session's live (and buffered) events; returns an unsubscribe fn. */
export function subscribe(sessionId: string, onEvent: (event: AgentEvent) => void): () => void {
  const entry = runs.get(sessionId);
  if (!entry) return () => {};
  for (const event of entry.buffer) onEvent(event);
  entry.subscribers.add(onEvent);
  return () => entry.subscribers.delete(onEvent);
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
