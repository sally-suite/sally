/**
 * EventSource wrapper that survives failed connections.
 *
 * The browser only auto-retries a *dropped* stream (readyState CONNECTING). When the
 * server answers with a non-200 (403 capability denial, 401 after token expiry, 5xx on
 * a container restart) EventSource goes CLOSED for good, and that tab silently stops
 * receiving — one-way chat. Re-open the stream ourselves in that case.
 */

const MAX_BACKOFF_MS = 15_000;

export interface ReconnectingEventSourceOptions {
  /** Resolved on every (re)connect so a refreshed token is used. */
  buildUrl: () => Promise<string> | string;
  /** Named server events, e.g. `thread.message`. */
  events?: Record<string, (ev: MessageEvent) => void>;
  onOpen?: () => void;
  onRetry?: (info: { delayMs: number }) => void;
}

export interface ReconnectingEventSource {
  close(): void;
}

export function openReconnectingEventSource(
  options: ReconnectingEventSourceOptions,
): ReconnectingEventSource {
  let disposed = false;
  let source: EventSource | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let attempt = 0;

  const schedule = () => {
    if (disposed) return;
    const delayMs = Math.min(1000 * 2 ** attempt, MAX_BACKOFF_MS);
    attempt += 1;
    options.onRetry?.({ delayMs });
    timer = setTimeout(() => void connect(), delayMs);
  };

  const connect = async () => {
    if (disposed) return;
    let url = '';
    try {
      url = await options.buildUrl();
    } catch {
      schedule();
      return;
    }
    if (disposed || !url) return;
    source = new EventSource(url);
    source.onopen = () => {
      attempt = 0;
      options.onOpen?.();
    };
    for (const [name, handler] of Object.entries(options.events || {})) {
      source.addEventListener(name, handler as EventListener);
    }
    source.onerror = () => {
      // CONNECTING => transient drop, the browser reconnects on its own.
      if (source && source.readyState === EventSource.CONNECTING) return;
      source?.close();
      source = null;
      schedule();
    };
  };

  void connect();

  return {
    close() {
      disposed = true;
      if (timer) clearTimeout(timer);
      timer = null;
      source?.close();
      source = null;
    },
  };
}

export default openReconnectingEventSource;
