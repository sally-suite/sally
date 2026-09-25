/**
 * Pending frontend tool requests: the loop parks a promise here when the model
 * calls a browser-executed tool; POST /respond resolves it with the result.
 * @module services/agent-loop/pending
 */

interface PendingEntry {
  resolve: (content: string) => void;
  reject: (error: Error) => void;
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
    const entry: PendingEntry = { resolve, reject };
    pending.set(key(sessionId, runId, callId), entry);
    const onAbort = () => {
      pending.delete(key(sessionId, runId, callId));
      reject(new Error('frontend tool request aborted'));
    };
    if (signal.aborted) return onAbort();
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
  pending.delete(k);
  if (isError) {
    entry.reject(new Error(content));
  } else {
    entry.resolve(content);
  }
  return true;
}
