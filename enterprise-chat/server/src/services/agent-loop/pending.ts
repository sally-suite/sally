/**
 * Pending frontend tool requests: the loop parks a promise here when the model
 * calls a browser-executed tool; POST /respond resolves it with the result.
 * @module services/agent-loop/pending
 */

/** A frontend tool request left unanswered for this long settles with an
 * "user is away" error so a backgrounded run cannot hang forever (design
 * doc §5.4 / P6: the loop receives a failed tool result and may finish). */
export const FRONTEND_TOOL_TIMEOUT_MS = 60_000;

interface PendingEntry {
  resolve: (content: string) => void;
  reject: (error: Error) => void;
  timer?: NodeJS.Timeout;
}

const pending = new Map<string, PendingEntry>();

function key(sessionId: string, runId: string, callId: string): string {
  return `${sessionId}::${runId}::${callId}`;
}

/** Park a promise until the frontend answers this call (or abort fires). */
export function waitForFrontendResult(
  sessionId: string,
  runId: string,
  callId: string,
  signal: AbortSignal,
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const k = key(sessionId, runId, callId);
    const entry: PendingEntry = { resolve, reject };
    pending.set(k, entry);
    const onAbort = () => {
      if (entry.timer) clearTimeout(entry.timer);
      pending.delete(k);
      reject(new Error('frontend tool request aborted'));
    };
    if (signal.aborted) return onAbort();
    entry.timer = setTimeout(() => {
      pending.delete(k);
      reject(new Error('frontend tool request timed out (user is away); continue without it or finish up'));
    }, FRONTEND_TOOL_TIMEOUT_MS);
    entry.timer.unref?.();
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/** Resolve a parked frontend request with the browser's answer. */
export function settleFrontendRequest(
  sessionId: string,
  runId: string,
  callId: string,
  content: string,
  isError: boolean,
): boolean {
  const k = key(sessionId, runId, callId);
  const entry = pending.get(k);
  if (!entry) return false;
  if (entry.timer) clearTimeout(entry.timer);
  pending.delete(k);
  if (isError) {
    entry.reject(new Error(content));
  } else {
    entry.resolve(content);
  }
  return true;
}
