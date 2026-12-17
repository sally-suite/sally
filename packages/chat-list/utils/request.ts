import { SHEET_CHAT_API_KEY, SHEET_CHAT_SITE } from "chat-list/config/site";
import { fail } from 'chat-list/components/ui/use-toast';
import { getLastAccount, getToken } from "chat-list/local/local";
import type { BackendScope } from 'chat-list/service/backend-scope';
import { rewriteToRelayExec, type RelayScopeState } from 'chat-list/service/relay-scope';
import { withReadOnlyRequestCache } from 'chat-list/utils/read-only-request-cache';


export type RetryConfig = {
  retries?: number;      // retry attempts (default 3)
  retryDelay?: number;   // initial delay in ms (default 500), exponential backoff
  retryOn?: number[];    // HTTP status codes that trigger retry (default 5xx)
};

export type RequestConfig = RequestInit & {
  params?: any;
  data?: any;
  hideErrorAlert?: boolean;
  retry?: RetryConfig;
  /** Desk build only: force the LOCAL desk server scope for this call. Other builds ignore it. */
  useLocalScope?: boolean;
  /** Desk build only: per-request scope override (ignored by other builds). */
  useScope?: BackendScope;
  /**
   * Per-request relay target (§5.5): undefined = use global activeRelayScope;
   * null = do not relay this call; object = relay to the specified device.
   */
  relayScope?: RelayScopeState | null;
  /**
   * Whether whitelisted read-only calls (get_projects / get_models) use the response cache (default true).
   * false = bypass TTL and refetch; in-flight requests for the same key are still deduped.
   */
  readCache?: boolean;
};

export type StreamRequestConfig = RequestInit & {
  params?: any;
  data?: any;
  parseChunk?: (chunkValue: string) => string;
  retry?: RetryConfig;
  /** Desk build only: force the LOCAL desk server scope for this call. Other builds ignore it. */
  useLocalScope?: boolean;
  /** Desk build only: per-request scope override (ignored by other builds). */
  useScope?: BackendScope;
  /** Per-request relay target (§5.5), same semantics as RequestConfig.relayScope. */
  relayScope?: RelayScopeState | null;
};

export type StreamCallback = (done: boolean, text: string, abort: () => void) => void;

export class ErrorWithCode extends Error {
  code: number;
  constructor(message: string, code: number) {
    super(message);
    this.code = code;
  }
}

function parseJson(text: string) {
  try {
    const result = JSON.parse(text);
    return result;
  } catch (e) {
    return text;
  }
}

/**
 * Generic retry wrapper (exponential backoff).
 * - Retries only when the status is listed in retryOn.
 * - Delay: retryDelay * 2^attempt (e.g. 500ms → 1000ms → 2000ms).
 */
async function withRetry<T>(
  fn: () => Promise<T>,
  config: RetryConfig = {}
): Promise<T> {
  const {
    retries = 3,
    retryDelay = 500,
    retryOn = [500, 502, 503, 504],
  } = config;

  let lastError: any;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;

      const shouldRetry =
        attempt < retries &&
        error instanceof ErrorWithCode &&
        retryOn.includes(error.code);

      if (!shouldRetry) break;

      const delay = retryDelay * Math.pow(2, attempt);
      console.warn(`[Retry] attempt ${attempt + 1}/${retries}, waiting ${delay}ms... (status: ${error.code})`);
      await new Promise((res) => setTimeout(res, delay));
    }
  }

  throw lastError;
}

async function* makeTextSteamLineIterator(reader: ReadableStreamDefaultReader) {
  const utf8Decoder = new TextDecoder("utf-8");
  let { value: chunk, done: readerDone } = await reader.read();
  chunk = chunk ? utf8Decoder.decode(chunk, { stream: true }) : "";
  const re = /\r\n|\n|\r/gm;
  let startIndex = 0;

  for (; ;) {
    // eslint-disable-next-line prefer-const
    const result = re.exec(chunk);
    if (!result) {
      if (readerDone) {
        break;
      }
      const remainder = chunk.substr(startIndex);
      ({ value: chunk, done: readerDone } = await reader.read());
      chunk =
        remainder + (chunk ? utf8Decoder.decode(chunk, { stream: true }) : "");
      startIndex = re.lastIndex = 0;
      continue;
    }
    yield chunk.substring(startIndex, result.index);
    startIndex = re.lastIndex;
  }
  if (startIndex < chunk.length) {
    yield chunk.substr(startIndex);
  }
}

export class Request {
  defaultConfig: RequestInit = {};
  baseUrl: string;
  token: string;

  constructor(defaultConfig = {}) {
    this.defaultConfig = defaultConfig;
  }

  async prepareConfig(url: string, config: RequestInit) {
    const mergedConfig = {
      ...this.defaultConfig,
      ...config,
      headers: {
        ...this.defaultConfig.headers,
        ...config.headers
      }
    };
    let fullUrl = url;
    // Relay rewrite: when a desktop project is active, whitelisted exec paths are wrapped
    // into POST /api/relay/device/:id/exec and forwarded via the enterprise server (docs §6).
    // Non-whitelisted paths and absolute URLs are unchanged; only applies when relay scope is on
    // (no effect on enter/mobile enterprise projects or desk builds).
    const relayed = !url.startsWith('http') ? rewriteToRelayExec(url, config.method as string | undefined, config.body, (config as any).relayScope) : null;
    if (relayed) {
      fullUrl = relayed.url;
      mergedConfig.method = 'POST';
      mergedConfig.body = relayed.body;
      mergedConfig.headers = {
        ...mergedConfig.headers,
        'Content-Type': 'application/json',
      };
    } else if (!url.startsWith('http')) {
      fullUrl = this.baseUrl ? this.baseUrl + url : url;
    }

    this.token = await getToken();

    if (this.token) {
      const lastAccount = getLastAccount() || "";
      mergedConfig.headers = {
        Authorization: `Bearer ${this.token}`,
        'request-id': lastAccount,
        ...mergedConfig.headers,
      };
    }

    return {
      url: fullUrl,
      config: mergedConfig
    };
  }

  async interceptFetch(url: string, config: RequestConfig) {
    const { retry, readCache, useLocalScope, useScope, relayScope, ...restConfig } = config;

    return withRetry(async () => {
      try {
        const { url: fullUrl, config: mergedConfig } = await this.prepareConfig(url, { ...restConfig, relayScope } as any);

        const runFetch = async () => {
          const response = await fetch(fullUrl, mergedConfig);

          if (!response.ok) {
            const text = await response.text();
            throw new ErrorWithCode(
              text || `Request failed with status ${response.status}`,
              response.status,
            );
          }

          const res = await response.json();
          if (Object.prototype.hasOwnProperty.call(res, 'code')) {
            if (res.code == 0) {
              return res.data;
            }
            throw new ErrorWithCode(res.message, res.code);
          }
          return res;
        };

        return await withReadOnlyRequestCache(
          url,
          fullUrl,
          mergedConfig,
          restConfig.method,
          readCache,
          runFetch,
        );
      } catch (error) {
        console.log(url, error);
        console.error('Request failed:', error.message);
        if (error.code == 403) {
          fail(error.message);
        }
        throw error;
      }
    }, retry);
  }

  /**
   * Open a GET SSE stream (re-attach to a live server run) and feed every raw
   * line to `onLine` until the server closes it or the caller aborts.
   *
   * Distinct from `interceptFetchByStreamLine`: that one POSTs a body and is
   * the run-start path; this one is an idempotent subscription
   * (`GET /agent-loop/events`), so it must not retry the request body.
   */
  async interceptSseGet(
    url: string,
    config: RequestConfig & { params?: Record<string, any> },
    onLine: (line: string) => void | Promise<void>
  ): Promise<void> {
    const { params, retry: _retry, ...restConfig } = config as any;
    const query = params
      ? Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== null)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join('&')
      : '';
    const target = query ? `${url}${url.includes('?') ? '&' : '?'}${query}` : url;
    const { url: fullUrl, config: mergedConfig } = await this.prepareConfig(target, restConfig);
    const response = await fetch(fullUrl, { ...mergedConfig, method: 'GET' });
    if (!response.ok) {
      const text = await response.text();
      throw new ErrorWithCode(
        text || `Request failed with status ${response.status}`,
        response.status
      );
    }
    const reader = response.body.getReader();
    try {
      for await (const line of makeTextSteamLineIterator(reader)) {
        await onLine(line);
      }
    } finally {
      try {
        reader.cancel();
      } catch {
        // already released
      }
    }
  }

  async interceptFetchByStreamLine(url: string, config: StreamRequestConfig, callback?: StreamCallback) {
    const { retry, ...restConfig } = config as any;

    return withRetry(async () => {
      const { url: fullUrl, config: mergedConfig } = await this.prepareConfig(url, restConfig);

      try {
        const { parseChunk, signal: externalSignal, ...rest } = mergedConfig as any;
        const controller = new AbortController();
        // 调用方传入的 signal（如 per-session 的 runSignal）与本请求的控制器
        // 桥接：外部 abort 时本请求跟着中止。此类调用方自行管理中止，不再
        // 注册全局 window.abort——否则并行 run 下其他插件/会话的 legacy stop
        // 会经 window.abort 误杀这条流（window.abort 指向最近一次注册的流）。
        if (externalSignal) {
          if (externalSignal.aborted) controller.abort();
          else externalSignal.addEventListener('abort', () => controller.abort(), { once: true });
        } else {
          window.abort = () => controller.abort();
        }

        const response = await fetch(fullUrl, {
          ...rest,
          method: 'POST',
          signal: controller.signal,
        });

        // Throw 5xx here so withRetry can retry before the stream body is consumed.
        if (!response.ok) {
          const text = await response.text();          
          throw new ErrorWithCode(
            text || `Request failed with status ${response.status}`,
            response.status
          );
        }

        const reader = response.body.getReader();
        let done = false;
        const stop = () => {
          done = true;
          controller.abort();
        };
        const lines = [];

        for await (const line of makeTextSteamLineIterator(reader)) {
          lines.push(line);
          if (callback) {
            await callback(done, line, stop);
          }
        }
        if (callback) {
          await callback(true, '', stop);
        }

        return lines;
      } catch (error) {
        console.error('Request failed:', error);
        if (error.code == 403) {
          fail(error.message);
        }
        throw error;
      }
    }, retry);
  }

  async interceptFetchByStream(url: string, config: StreamRequestConfig, callback?: StreamCallback) {
    const { retry, ...restConfig } = config as any;

    return withRetry(async () => {
      const { url: fullUrl, config: mergedConfig } = await this.prepareConfig(url, restConfig);

      try {
        const { parseChunk, ...rest } = mergedConfig as any;
        const controller = new AbortController();
        window.abort = () => controller.abort();

        const response = await fetch(fullUrl, {
          ...rest,
          method: 'POST',
          signal: controller.signal,
        });

        // Throw 5xx here so withRetry can retry before the stream body is consumed.
        if (!response.ok) {
          const text = await response.text();
          throw new ErrorWithCode(
            text || `Request failed with status ${response.status}`,
            response.status
          );
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let done = false;
        const stop = () => {
          done = true;
          controller.abort();
        };
        let text = '';

        while (!done) {
          const { value, done: doneReading } = await reader.read();
          done = doneReading;
          let chunkValue = decoder.decode(value);
          if (parseChunk) {
            chunkValue = parseChunk(chunkValue);
          }
          text += chunkValue;
          if (callback) {
            await callback(done, text, stop);
          }
        }

        const result = parseJson(text);
        if (typeof result === 'string') {
          return result;
        } else if (typeof result === 'object') {
          if (result.code == 0) {
            return result.data;
          } else if (result.code == -1) {
            throw new ErrorWithCode(result.message, result.code);
          } else {
            return result;
          }
        }
      } catch (error) {
        console.error('Request failed:', error);
        console.log(error.stack);
        if (error.code == 403) {
          fail(error.message);
        }
        throw error;
      }
    }, retry);
  }

  get(url: string, config: RequestConfig = {}) {
    return this.interceptFetch(url, {
      method: 'GET',
      ...config,
    });
  }

  post(url: string, body = {}, config: RequestConfig = {}) {
    return this.interceptFetch(url, {
      method: 'POST',
      body: JSON.stringify(body),
      ...config,
    });
  }

  stream(url: string, body = {}, config: StreamRequestConfig = {}, callback?: StreamCallback) {
    return this.interceptFetchByStream(url, {
      method: 'POST',
      body: JSON.stringify(body),
      ...config,
    }, callback);
  }

  streamLine(url: string, body = {}, config: StreamRequestConfig = {}, callback?: StreamCallback) {
    return this.interceptFetchByStreamLine(url, {
      method: 'POST',
      body: JSON.stringify(body),
      ...config,
    }, callback);
  }

  async fetch(url: string, config: RequestConfig) {
    try {
      const { url: fullUrl, config: mergedConfig } = await this.prepareConfig(url, config);
      const response = await fetch(fullUrl, {
        ...mergedConfig,
        method: "POST"
      });
      if (!response.ok) {
        const text = await response.text();
        throw new ErrorWithCode(`Request failed with status ${response.status},${text}`, response.status);
      }
      return response;
    } catch (error) {
      console.error('Request failed:', error.message);
      if (!config.hideErrorAlert) {
        fail(error.message);
      }
      throw error;
    }
  }
}

const defaultConfig = {
  headers: {
    'Content-Type': 'application/json',
  },
};

const request = new Request(defaultConfig);
request.baseUrl = SHEET_CHAT_SITE;
export default request;