import { fail } from 'chat-list/components/ui/use-toast';
import { getActiveBackendScope, getLlmApiScope, getLocalDeskScope, prepareAuthHeaders, clearAllSourceTokens, type BackendScope } from 'chat-list/service/backend-scope';
import { clearRemoteSession, isRemoteAuthenticated } from 'chat-list/local/remote';
import { fetchRemoteSessionState } from 'chat-list/service/auth.remote';
import { rewriteToRelayExec, type RelayScopeState } from 'chat-list/service/relay-scope';
import { withReadOnlyRequestCache } from 'chat-list/utils/read-only-request-cache';

const LLM_SCOPE_PATHS = ['/api/chat_proxy', '/api/gpt'];
function pathUsesLlmScope(url: string): boolean {
  if (!isRemoteAuthenticated()) return false;
  return LLM_SCOPE_PATHS.some((p) => url.includes(p));
}

export type RetryConfig = {
  retries?: number;
  retryDelay?: number;
  retryOn?: number[];
};

export type RequestConfig = RequestInit & {
  params?: any;
  data?: any;
  hideErrorAlert?: boolean;
  retry?: RetryConfig;
  /** When true, use enterprise scope for this call (models / chat_proxy) even if project is local. */
  useLlmScope?: boolean;
  /** When true, force the LOCAL desk server scope for this call (source list / local model management). */
  useLocalScope?: boolean;
  /** Per-request scope override — routes this call WITHOUT touching the global active scope (no backend_scope_changed events, no races). */
  useScope?: BackendScope;
  /**
   * Per-request relay target (§5.5): undefined = use global activeRelayScope;
   * null = do not relay this call even if a desktop project is active;
   * object = relay to the specified device.
   */
  relayScope?: RelayScopeState | null;
  /** Whitelisted read APIs: use TTL cache (default true). false = refresh, still merge in-flight. */
  readCache?: boolean;
};

export type StreamRequestConfig = RequestInit & {
  params?: any;
  data?: any;
  parseChunk?: (chunkValue: string) => string;
  retry?: RetryConfig;
  useLlmScope?: boolean;
  useLocalScope?: boolean;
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
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function withRetry<T>(fn: () => Promise<T>, config: RetryConfig = {}): Promise<T> {
  const { retries = 3, retryDelay = 500, retryOn = [500, 502, 503, 504] } = config;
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
      await new Promise((res) => setTimeout(res, delay));
    }
  }
  throw lastError;
}

async function* makeTextSteamLineIterator(reader: ReadableStreamDefaultReader) {
  const utf8Decoder = new TextDecoder('utf-8');
  let { value: chunk, done: readerDone } = await reader.read();
  chunk = chunk ? utf8Decoder.decode(chunk, { stream: true }) : '';
  const re = /\r\n|\n|\r/gm;
  let startIndex = 0;
  for (;;) {
    const result = re.exec(chunk);
    if (!result) {
      if (readerDone) break;
      const remainder = chunk.substr(startIndex);
      ({ value: chunk, done: readerDone } = await reader.read());
      chunk = remainder + (chunk ? utf8Decoder.decode(chunk, { stream: true }) : '');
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

function resolveScope(url: string, config?: { useLocalScope?: boolean; useLlmScope?: boolean; useScope?: BackendScope }) {
  if (config?.useScope) {
    return config.useScope;
  }
  if (config?.useLocalScope) {
    return getLocalDeskScope();
  }
  if (config?.useLlmScope || pathUsesLlmScope(url)) {
    return getLlmApiScope();
  }
  return getActiveBackendScope();
}

/**
 * Remote 401: a remote-scope request can fail with 401 for reasons unrelated
 * to the enterprise session (permissions, missing resource, a scope-routing
 * race at startup). Never destroy the session or pop the dialog on the raw
 * 401 alone — ask the local desk server (single source of truth, it
 * re-validates the token against the enterprise server) whether the session
 * is still valid. Only when the server reports no/invalid session do we clear
 * the client cache and surface the enterprise login dialog.
 */
let remoteAuthVerify: Promise<void> | null = null;

async function verifyRemoteSessionThenNotify(): Promise<void> {
  // Debounce: several parallel remote 401s share one verification.
  if (remoteAuthVerify) return remoteAuthVerify;
  remoteAuthVerify = (async () => {
    try {
      const session = await fetchRemoteSessionState();
      // undefined = local desk server unreachable / network error → do not
      // log the user out because of a connectivity hiccup.
      if (session === undefined) return;
      if (session) {
        // Server says the enterprise session is still valid → transient 401
        // (permissions etc.). Keep everything as is.
        return;
      }
      // Server confirms: no / expired enterprise session. Clear the client
      // cache only — the dialog is NOT auto-opened here; userContext's
      // checkUserState re-syncs the auth state and the normal gating decides
      // whether the activation dialog is needed (same as before the
      // enterprise mode existed).
      clearRemoteSession();
      clearAllSourceTokens();
    } catch {
      /* never break the caller because of the verification */
    } finally {
      remoteAuthVerify = null;
    }
  })();
  return remoteAuthVerify;
}

function handleRemoteAuthError(url: string, code: number, scope?: BackendScope) {
  if (code !== 401) return;
  const usedScope = scope ?? resolveScope(url);
  if (usedScope?.kind !== 'remote') return;
  verifyRemoteSessionThenNotify();
}

export class Request {
  defaultConfig: RequestInit = {};
  baseUrl: string;
  token: string;

  constructor(defaultConfig = {}) {
    this.defaultConfig = defaultConfig;
  }

  async prepareConfig(url: string, config: RequestInit & { useLlmScope?: boolean; useLocalScope?: boolean; useScope?: BackendScope; relayScope?: RelayScopeState | null }) {
    // Relay 中继改写（docs 第 6 节）：desktop 项目激活时，执行面请求（白名单
    // 前缀）封装进 POST /api/relay/device/:id/exec 信封，经企业服转发到电脑端。
    // 注意：enter 与 desk 构建的 resolve.extensions 中 .desk 变体优先于通用 .ts，
    // 实际生效的 request 模块是本文件 —— 改写逻辑必须在这里生效。
    // 非白名单路径与绝对地址保持原行为；relay 作用域未激活（desk 本地/企业项目）
    // 时 rewriteToRelayExec 返回 null，对现有链路零影响。
    // config.relayScope（§5.5）允许按请求指定中继目标，不依赖全局 activeRelayScope。
    const relayed = !url.startsWith('http') ? rewriteToRelayExec(url, config.method, config.body, config.relayScope) : null;
    const scope = resolveScope(url, config);
    const mergedConfig = {
      ...this.defaultConfig,
      ...config,
      headers: {
        ...this.defaultConfig.headers,
        ...config.headers,
      },
    };
    let fullUrl = url;
    if (relayed) {
      // rewriteToRelayExec 返回的是相对路径（/api/relay/device/:id/exec）。
      // enter/desk 下 scope.baseUrl 恒为 ''（同源），拼接是严格 no-op；
      // 移动端没有同源后端，必须补上激活企业端的绝对地址，否则中继请求
      // 会打到 capacitor://localhost 上直接 404。
      fullUrl = scope.baseUrl ? scope.baseUrl + relayed.url : relayed.url;
      mergedConfig.method = 'POST';
      mergedConfig.body = relayed.body;
      mergedConfig.headers = {
        ...mergedConfig.headers,
        'Content-Type': 'application/json',
      };
    } else if (!url.startsWith('http')) {
      fullUrl = scope.baseUrl ? scope.baseUrl + url : url;
    }
    const authHeaders = await prepareAuthHeaders(scope);
    this.token = authHeaders.Authorization?.replace(/^Bearer\s+/i, '') || '';
    mergedConfig.headers = {
      ...mergedConfig.headers,
      ...authHeaders,
    };
    return { url: fullUrl, config: mergedConfig };
  }

  async interceptFetch(url: string, config: RequestConfig) {
    const { retry, useLlmScope, useLocalScope, useScope, relayScope, readCache, ...restConfig } = config;

    return withRetry(async () => {
      try {
        const { url: fullUrl, config: mergedConfig } = await this.prepareConfig(url, {
          ...restConfig,
          useLlmScope,
          useLocalScope,
          useScope,
          relayScope,
        });

        const runFetch = async () => {
          const response = await fetch(fullUrl, mergedConfig);
          if (!response.ok) {
            const text = await response.text();
            throw new ErrorWithCode(text || `Request failed with status ${response.status}`, response.status);
          }
          const res = await response.json();
          if (Object.prototype.hasOwnProperty.call(res, 'code')) {
            if (res.code == 0) return res.data;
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
      } catch (error: any) {
        console.error('Request failed:', error.message);
        handleRemoteAuthError(url, error?.code);
        if (error?.code == 403) fail(error.message);
        throw error;
      }
    }, retry);
  }

  /**
   * 打开一条 GET SSE 流（重新接入服务端仍在运行的 run），把每一行原始数据
   * 交给 `onLine`，直到服务端关闭流或调用方 abort。
   *
   * 与 interceptFetchByStreamLine 的区别：后者走 POST 带 body，是发起 run 的
   * 路径；本方法是幂等的订阅（GET /agent-loop/events），不应对请求体做重试。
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
        // 流已释放
      }
    }
  }

  async interceptFetchByStreamLine(url: string, config: StreamRequestConfig, callback?: StreamCallback) {
    const { retry, useLlmScope, useLocalScope, useScope, relayScope, ...restConfig } = config as any;
    return withRetry(async () => {
      const { url: fullUrl, config: mergedConfig } = await this.prepareConfig(url, {
        ...restConfig,
        useLlmScope,
        useLocalScope,
        useScope,
        relayScope,
      });
      try {
        const { parseChunk, signal: externalSignal, ...rest } = mergedConfig as any;
        const controller = new AbortController();
        // 调用方传入的 signal（如 per-session 的 runSignal）与本请求的控制器
        // 桥接：外部 abort 时本请求跟着中止。此类调用方自行管理中止，不再
        // 注册全局 window.abort——否则并行 run 下其他插件/会话的 legacy stop
        // 会经 window.abort 误杀这条流（window.abort 指向最近一次注册的流）。
        // 与 request.ts 的 run 路径保持一致。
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
        if (!response.ok) {
          const text = await response.text();
          throw new ErrorWithCode(text || `Request failed with status ${response.status}`, response.status);
        }
        const reader = response.body!.getReader();
        let done = false;
        const stop = () => {
          done = true;
          controller.abort();
        };
        const lines: string[] = [];
        for await (const line of makeTextSteamLineIterator(reader)) {
          lines.push(line);
          if (callback) await callback(done, line, stop);
        }
        if (callback) await callback(true, '', stop);
        return lines;
      } catch (error) {
        console.error('Request failed:', error);
        handleRemoteAuthError(url, error.code);
        if (error.code == 403) fail(error.message);
        throw error;
      }
    }, retry);
  }

  async interceptFetchByStream(url: string, config: StreamRequestConfig, callback?: StreamCallback) {
    const { retry, useLlmScope, useLocalScope, useScope, relayScope, ...restConfig } = config as any;
    return withRetry(async () => {
      const { url: fullUrl, config: mergedConfig } = await this.prepareConfig(url, {
        ...restConfig,
        useLlmScope,
        useLocalScope,
        useScope,
        relayScope,
      });
      try {
        const { parseChunk, ...rest } = mergedConfig as any;
        const controller = new AbortController();
        window.abort = () => controller.abort();
        const response = await fetch(fullUrl, { ...rest, method: 'POST', signal: controller.signal });
        if (!response.ok) {
          const text = await response.text();
          throw new ErrorWithCode(text || `Request failed with status ${response.status}`, response.status);
        }
        const reader = response.body!.getReader();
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
          if (parseChunk) chunkValue = parseChunk(chunkValue);
          text += chunkValue;
          if (callback) await callback(done, text, stop);
        }
        const result = parseJson(text);
        if (typeof result === 'string') return result;
        if (typeof result === 'object') {
          if (result.code == 0) return result.data;
          if (result.code == -1) throw new ErrorWithCode(result.message, result.code);
          return result;
        }
      } catch (error) {
        console.error('Request failed:', error);
        handleRemoteAuthError(url, error.code);
        if (error.code == 403) fail(error.message);
        throw error;
      }
    }, retry);
  }

  get(url: string, config: RequestConfig = {}) {
    return this.interceptFetch(url, { method: 'GET', ...config });
  }

  post(url: string, body = {}, config: RequestConfig = {}) {
    return this.interceptFetch(url, { method: 'POST', body: JSON.stringify(body), ...config });
  }

  stream(url: string, body = {}, config: StreamRequestConfig = {}, callback?: StreamCallback) {
    return this.interceptFetchByStream(url, { method: 'POST', body: JSON.stringify(body), ...config }, callback);
  }

  streamLine(url: string, body = {}, config: StreamRequestConfig = {}, callback?: StreamCallback) {
    return this.interceptFetchByStreamLine(url, { method: 'POST', body: JSON.stringify(body), ...config }, callback);
  }

  async fetch(url: string, config: RequestConfig) {
    try {
      const { url: fullUrl, config: mergedConfig } = await this.prepareConfig(url, config);
      const response = await fetch(fullUrl, { ...mergedConfig, method: 'POST' });
      if (!response.ok) {
        const text = await response.text();
        throw new ErrorWithCode(`Request failed with status ${response.status},${text}`, response.status);
      }
      return response;
    } catch (error) {
      console.error('Request failed:', error.message);
      if (!config.hideErrorAlert) fail(error.message);
      throw error;
    }
  }
}

const defaultConfig = {
  headers: { 'Content-Type': 'application/json' },
};

const request = new Request(defaultConfig);
request.baseUrl = '';
export default request;
