/**
 * Client for the server-side agent loop (ported from DeepSeek Harness).
 *
 * Protocol: POST /api/agent-loop/run answers with an SSE stream of
 * AgentEvent envelopes ({ seq, sessionId, runId, type, payload }); frontend
 * tools round-trip through POST /api/agent-loop/respond.
 * @module service/agent-loop
 */

import http from 'chat-list/utils/request';
import type { RequestConfig, StreamRequestConfig } from 'chat-list/utils/request';
import { gen } from 'chat-list/utils/api';
import api from 'chat-list/api/api';
import {
  updateAgentRunState,
  isSessionRunning,
} from 'chat-list/store/agent-run-state';
import {
  agentLoopShouldUseLocalDesk,
  markAgentLoopUsesLocalDesk,
} from 'chat-list/utils/desk-embedded-browser';
import { rememberSessionProjectRef, sessionRequestScope } from 'chat-list/service/session-scope';

const cancelAgentLoop = gen(api.cancelAgentLoop);
export const respondAgentLoop = gen(api.respondAgentLoop);

function agentLoopDeskScope(sessionId: string): Pick<RequestConfig, 'useLocalScope' | 'useScope' | 'relayScope'> {
  // §5.5：按会话记录的项目引用路由（desk: useScope；企业端: relayScope）；
  // 无记录时退回既有的本地标记 / 全局作用域。
  const scoped = sessionRequestScope(sessionId);
  if (Object.keys(scoped).length > 0) {
    return scoped;
  }
  return agentLoopShouldUseLocalDesk(sessionId) ? { useLocalScope: true } : {};
}
const getAgentLoopTraces = gen(api.getAgentLoopTraces);
const getAgentLoopStatusApi = gen(api.agentLoopStatus);

export type AgentEventType =
  | 'run'
  | 'run.start'
  | 'turn.start'
  | 'step.start'
  | 'reasoning.delta'
  | 'message.delta'
  | 'message.complete'
  | 'tool.call'
  | 'tool.result'
  | 'approval.request'
  | 'approval.decision'
  | 'frontend.tool.request'
  | 'ui.card'
  | 'loop.done'
  | 'error'
  | 'usage';

export interface AgentEvent {
  seq: number;
  sessionId: string;
  runId: string;
  ts: string;
  type: AgentEventType;
  turn?: number;
  step?: number;
  payload: any;
  /**
   * Sub-agent delegation: present only on child events bridged into the parent
   * stream. `runId` is the child run's; clients fold these into the delegate
   * tool card (and route /respond answers to the child session).
   */
  childSessionId?: string;
  parentRunId?: string;
  depth?: number;
}

export interface FrontendToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface RunAgentLoopParams {
  sessionId: string;
  instruction?: string;
  /** History without the system message; last item is the new user input. */
  messages: { role: 'user' | 'assistant'; content: string }[];
  /** Registered server tool names to expose. */
  tools?: string[];
  /** Tools the model may call but that execute in this browser. */
  frontendTools?: FrontendToolDefinition[];
  /**
   * Permission preset for this run (Harness permission-presets port):
   * 'read-only' rejects mutating shell commands, 'workspace-write' asks for
   * approval on risky ones (default), 'full-access' runs without approval.
   */
  permissionMode?: 'read-only' | 'workspace-write' | 'full-access';
  model?: string;
  provider?: string;
  temperature?: number;
  maxSteps?: number;
  projectId?: number;
  permissionMode?: 'read-only' | 'workspace-write' | 'full-access';
  /**
   * The user turn, sent so the SERVER persists it (the run outlives the
   * client: a detached browser must not be the only writer of chat history).
   * `_id` is the client message id; the server stores it verbatim so the
   * client's later incremental sync dedupes against the same row.
   */
  userMessage?: any;
  /** Serialized tree snapshot at run start (frontend serializeTree output). */
  treeSnapshot?: any;
  /** Turn node id (== the user message `_id`) this run's messages attach to. */
  treeTurnId?: string | null;
  llmBackend?: 'local' | 'remote';
  enterpriseBaseUrl?: string;
  enterpriseToken?: string;
}

export interface AgentLoopHandlers {
  onEvent?: (event: AgentEvent) => void;
  /**
   * Called when the model requests a frontend tool. Return the tool result
   * content; the service posts it back via /respond automatically.
   */
  onFrontendTool?: (name: string, args: any) => Promise<string>;
  signal?: AbortSignal;
}

/** Parse one SSE line ("data: {...}") into an AgentEvent; null for non-data lines. */
function parseSseLine(line: string): { event?: string; data?: any } {
  const trimmed = line.replace(/\r$/, '');
  if (trimmed.startsWith('event:')) {
    return { event: trimmed.slice(6).trim() };
  }
  if (trimmed.startsWith('data:')) {
    const raw = trimmed.slice(5).trim();
    try {
      return { data: JSON.parse(raw) };
    } catch {
      return { data: raw };
    }
  }
  return {};
}

/**
 * Per-session high-water seq for reconnect (`GET /api/agent-loop/events?fromSeq=N`).
 * The server buffers a full run without trimming, so resuming by seq fills gaps without
 * replaying rendered events (replay collides on msgId and causes typewriter jumps on mobile).
 * After refresh the map is empty → omit fromSeq → full replay, same as before.
 *
 * The cursor must bind to runId: seq resets to 1 each run (per-run, not per-session).
 * Reusing an old cursor (e.g. 40) filters out the whole new run after reconnect.
 * We store runId and invalidate across runs.
 */
const sessionEventSeq = new Map<string, { runId: string; seq: number }>();

/** Highest consumed seq for the session (0 if missing or different run → full replay). */
export function getAgentLoopSeq(sessionId: string, runId?: string): number {
  const entry = sessionEventSeq.get(sessionId);
  if (!entry) return 0;
  if (runId && entry.runId !== runId) return 0;
  return entry.seq;
}

/** Clear cursor before a new run (or to force full replay after reload). */
export function resetAgentLoopSeq(sessionId: string): void {
  sessionEventSeq.delete(sessionId);
}

function recordAgentLoopSeq(event: AgentEvent, fallbackSessionId?: string): void {
  const sessionId = event?.sessionId || fallbackSessionId;
  if (!sessionId || typeof event?.seq !== 'number') return;
  const prev = sessionEventSeq.get(sessionId);
  if (!prev || prev.runId !== event.runId) {
    sessionEventSeq.set(sessionId, { runId: event.runId, seq: event.seq });
    return;
  }
  if (event.seq > prev.seq) sessionEventSeq.set(sessionId, { runId: prev.runId, seq: event.seq });
}

/**
 * Build a stateful SSE line handler shared by the run-start stream and the
 * re-attach stream: both carry the SAME event envelopes, so mapping must be
 * identical (message ids, frontend-tool round-trips, run announcements).
 */
function makeSseLineHandler(sessionId: string, handlers: AgentLoopHandlers) {
  const { onEvent, onFrontendTool } = handlers;
  const seenRunIds = new Set<string>();
  let currentEventName = '';

  return async (line: string): Promise<void> => {
    const parsed = parseSseLine(line);
    if (parsed.event) {
      currentEventName = parsed.event;
      return;
    }
    if (parsed.data === undefined) return;

    if (currentEventName === 'open') return;

    if (currentEventName === 'run') {
      // run announcement: { runId } — remember it for /respond correlation.
      seenRunIds.add(parsed.data.runId);
      onEvent?.({
        seq: 0, sessionId, runId: parsed.data.runId,
        ts: new Date().toISOString(), type: 'run', payload: parsed.data,
      });
      return;
    }

    const event = parsed.data as AgentEvent;
    if (!event || !event.type) return;
    // Track cursor for fromSeq resume (includes frontend.tool.request events)
    recordAgentLoopSeq(event, sessionId);

    if (event.type === 'frontend.tool.request' && onFrontendTool) {
      try {
        const content = await onFrontendTool(event.payload.name, event.payload.arguments);
        await respondAgentLoop({
          sessionId: event.sessionId,
          runId: event.runId,
          callId: event.payload.callId,
          content,
        });
      } catch (error: any) {
        await respondAgentLoop({
          sessionId: event.sessionId,
          runId: event.runId,
          callId: event.payload.callId,
          content: `Error: ${String(error?.message ?? error)}`,
          isError: true,
        });
      }
      return;
    }

    onEvent?.(event);
  };
}

/**
 * Run one agent-loop turn on the server and stream its events. Resolves when
 * the run ends (loop.done / error / connection closed).
 */
export async function runAgentLoop(params: RunAgentLoopParams, handlers: AgentLoopHandlers = {}): Promise<void> {
  const { signal } = handlers;
  const handleLine = makeSseLineHandler(params.sessionId, handlers);
  // New run resets seq to 1 server-side — drop stale cursor or reconnect would filter all events
  resetAgentLoopSeq(params.sessionId);

  if (params.tools?.some((t) => typeof t === 'string' && t.startsWith('browser_'))) {
    markAgentLoopUsesLocalDesk(params.sessionId);
  }
  // 固化本会话所属的项目作用域：切走项目/刷新后 cancel / status / re-attach 仍打对后端
  rememberSessionProjectRef(params.sessionId);

  await http.interceptFetchByStreamLine('/api/agent-loop/run', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    method: 'POST',
    // signal 会被 request 层解构并桥接到本请求的控制器：并行 run 时
    // stop 只掐掉本会话的流，不影响其他会话的后台连接。
    signal,
    ...agentLoopDeskScope(params.sessionId),
  }, async (done, line) => {
    if (done) return;
    await handleLine(line);
  });
}

/**
 * Probe whether the session has a live (unsettled) server run. Used when a
 * conversation is opened / the page regains focus: the run survives a client
 * detach, so the UI must re-attach instead of showing a dead conversation.
 */
export async function getAgentLoopStatus(
  sessionId: string
): Promise<{ running: boolean; runId?: string }> {
  try {
    const result: any = await getAgentLoopStatusApi({ sessionId }, agentLoopDeskScope(sessionId));
    return { running: result?.running === true, runId: result?.runId };
  } catch (error) {
    console.warn('[agent-loop] status probe failed', error);
    return { running: false };
  }
}

/**
 * Re-attach to the session's live run: subscribes to GET /agent-loop/events,
 * which replays every buffered event first and then streams live ones. The
 * server persists the same messages in the background, so re-attaching only
 * needs to rebuild the UI from the identical event stream (same msgIds →
 * dedupable merge with whatever the client already rendered).
 */
export async function attachAgentLoop(
  sessionId: string,
  handlers: AgentLoopHandlers & { fromSeq?: number; runId?: string } = {}
): Promise<void> {
  const { signal } = handlers;
  // Default: resume from consumed seq; explicit 0 / no record / different run → full replay
  const fromSeq = handlers.fromSeq ?? getAgentLoopSeq(sessionId, handlers.runId);
  const handleLine = makeSseLineHandler(sessionId, handlers);
  await http.interceptSseGet('/api/agent-loop/events', {
    params: { sessionId, ...(fromSeq > 0 ? { fromSeq } : {}) },
    signal,
    ...agentLoopDeskScope(sessionId),
  } as StreamRequestConfig, (line) => {
    handleLine(line);
  });
}

/** Result of attachAgentLoopWithReconnect. */
export interface AgentLoopAttachResult {
  /** Run reached a terminal event (loop.done / error). */
  settled: boolean;
  /** Gave up after max retries. */
  gaveUp: boolean;
}

/**
 * Re-attach with automatic resume after disconnect.
 *
 * Mobile backgrounding, lock screen, and network handoff drop SSE while the server run
 * continues. This retries with exponential backoff keyed on seq until a terminal event,
 * the server reports the run stopped, or retries are exhausted.
 *
 * Backoff cap matches `utils/reconnecting-event-source.ts` (15s). While offline, wait for
 * the browser `online` event or timeout before retrying.
 */
export async function attachAgentLoopWithReconnect(
  sessionId: string,
  handlers: AgentLoopHandlers & {
    /** Max reconnect attempts after the first, default 6 */
    maxRetries?: number;
    /** Max wait for network recovery per wait, default 30s */
    onlineWaitMs?: number;
    /** Called before each backoff retry (UI can show "Reconnecting…") */
    onRetry?: (info: { attempt: number; delayMs: number }) => void;
    /** Target run; mismatch with cursor runId → full replay (seq is per-run) */
    runId?: string;
  } = {}
): Promise<AgentLoopAttachResult> {
  const { maxRetries = 6, onlineWaitMs = 30_000, onRetry, ...rest } = handlers;
  const { signal } = rest;
  let settled = false;
  const watchTerminal = rest.onEvent
    ? (event: AgentEvent) => {
        if (event?.type === 'loop.done' || event?.type === 'error') settled = true;
        rest.onEvent?.(event);
      }
    : undefined;
  const wrapped: AgentLoopHandlers & { runId?: string } = { ...rest, ...(watchTerminal ? { onEvent: watchTerminal } : {}) };

  for (let attempt = 0; ; attempt += 1) {
    try {
      await attachAgentLoop(sessionId, wrapped);
    } catch (error: any) {
      if (signal?.aborted) throw error;
    }
    if (settled || signal?.aborted) return { settled, gaveUp: false };

    // Stream ended without terminal event — distinguish finished run vs dropped connection
    const status = await probeAgentLoopRunning(sessionId, signal);
    if (status === 'stopped' || signal?.aborted) return { settled: status === 'stopped', gaveUp: false };

    if (attempt >= maxRetries) {
      console.warn('[agent-loop] re-attach gave up after retries', sessionId);
      return { settled: false, gaveUp: true };
    }
    const delayMs = Math.min(1000 * 2 ** attempt, 15_000);
    onRetry?.({ attempt: attempt + 1, delayMs });
    await sleepWithAbort(delayMs, signal);
    if (signal?.aborted) return { settled: false, gaveUp: false };
    await waitForOnline(onlineWaitMs, signal);
    if (signal?.aborted) return { settled: false, gaveUp: false };
  }
}

/** 'running' | 'stopped' | 'unknown' (probe failed, often still offline) */
async function probeAgentLoopRunning(sessionId: string, signal?: AbortSignal): Promise<'running' | 'stopped' | 'unknown'> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'unknown';
  try {
    const status = await getAgentLoopStatus(sessionId);
    return status.running ? 'running' : 'stopped';
  } catch (error: any) {
    if (signal?.aborted) return 'unknown';
    return 'unknown';
  }
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      if (signal) signal.removeEventListener('abort', done);
      resolve();
    };
    if (signal?.aborted) return done();
    signal?.addEventListener('abort', done, { once: true });
    setTimeout(() => {
      signal?.removeEventListener('abort', done);
      done();
    }, ms);
  });
}

/** Wait for `online` when offline; timeout or no window → resolve and let backoff retry */
export function waitForOnline(timeoutMs: number, signal?: AbortSignal): Promise<void> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined' || navigator.onLine !== false) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout>;
    const finish = () => {
      clearTimeout(timer);
      window.removeEventListener('online', finish);
      signal?.removeEventListener('abort', finish);
      resolve();
    };
    timer = setTimeout(finish, timeoutMs);
    window.addEventListener('online', finish, { once: true });
    signal?.addEventListener('abort', finish, { once: true });
  });
}

/** Abort the session's live server-side run. */
export async function cancelAgentLoopRun(sessionId: string): Promise<void> {
  await cancelAgentLoop({ sessionId }, agentLoopDeskScope(sessionId));
}

/** Extract the payload array from the standard {code, data} wrapper (or raw array). */
function unwrap<T>(response: any): T | null {
  if (Array.isArray(response)) return response;
  if (response && Array.isArray(response.data)) return response.data;
  return null;
}

/** List run ids of a session, newest first. */
export async function listAgentLoopRuns(sessionId: string): Promise<string[]> {
  const response = await getAgentLoopTraces({ sessionId });
  return unwrap<string>(response) ?? [];
}

const getAgentLoopStatusesApi = gen(api.agentLoopStatuses);

/**
 * 服务端当前用户全部 live runs（会话列表「运行中」标记的兜底数据源：
 * 页面刷新后本地 per-session 状态 Map 为空，靠这个接口恢复监控视图）。
 * 返回仍在运行的 sessionId 集合。
 */
export async function getAgentLoopRunningSessions(): Promise<string[]> {
  try {
    const response = await getAgentLoopStatusesApi({});
    const rows = unwrap<{ sessionId: string; runId: string }>(response) ?? [];
    return rows.map((r) => String(r.sessionId)).filter(Boolean);
  } catch (error) {
    console.warn('[agent-loop] statuses fetch failed', error);
    return [];
  }
}

/**
 * 以服务端实况校正一个会话的本地运行状态（仅写 per-session Map，不碰 UI）。
 * 后台运行的会话其 SSE 流断掉时，UI 写入被 isStaleRun 拦掉、但服务端 run
 * 可能仍在继续——调用这里保证会话列表的「运行中」标记不失真。
 */
export async function reconcileAgentRunState(sessionId: string): Promise<void> {
  // 离线时 getAgentLoopStatus 会把 fetch 失败吞成 running:false，与「run 已
  // 结束」不可区分——离线时保持本地现状（监控标记不失真），等网络恢复后
  // 的下一次校正再收敛。
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const status = await getAgentLoopStatus(sessionId);
  // 校正发生在流结束之后（finally / catch / 续连兜底），attached 一律复位。
  if (status.running) {
    updateAgentRunState(sessionId, { running: true, attached: false, cancelled: false, status: 'processing', activity: null, typing: false });
  } else if (isSessionRunning(sessionId)) {
    updateAgentRunState(sessionId, { running: false, attached: false, status: 'done', activity: null, typing: false });
  }
}

/** Replay one run's events (or the latest run when runId is omitted). */
export async function getAgentLoopTrace(sessionId: string, runId?: string): Promise<AgentEvent[]> {
  const response = await getAgentLoopTraces({ sessionId, ...(runId ? { runId } : {}) });
  return unwrap<AgentEvent>(response) ?? [];
}
