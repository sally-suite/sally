/**
 * Client for the server-side agent loop (ported from DeepSeek Harness).
 *
 * Protocol: POST /api/agent-loop/run answers with an SSE stream of
 * AgentEvent envelopes ({ seq, sessionId, runId, type, payload }); frontend
 * tools round-trip through POST /api/agent-loop/respond.
 * @module service/agent-loop
 */

import http from 'chat-list/utils/request';
import { gen } from 'chat-list/utils/api';
import api from 'chat-list/api/api';

const cancelAgentLoop = gen(api.cancelAgentLoop);
export const respondAgentLoop = gen(api.respondAgentLoop);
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
 * 每个会话已消费事件的最大 seq，作为断线重连的游标回传服务端
 * （`GET /api/agent-loop/events?fromSeq=N`）。服务端一轮 run 的 buffer 保留全部事件
 * 且不裁剪，因此按 seq 续流既能补上掉线期间漏掉的事件，又不会把已渲染的
 * 事件重放一遍（重放会因 msgId 相同而重复覆盖，移动端打字机表现为回跳）。
 * 页面刷新后表为空 → fromSeq 省略 → 全量回放重建视图，与原行为一致。
 *
 * 游标必须与 runId 绑定：`seq` 由 `AgentLoop` 实例逐轮从 1 自增（per-run，不是
 * per-session）。同一会话发起第二轮 run 时 seq 会从头计数，若沿用上一轮遗留的
 * 游标（例如 40），`seq > fromSeq` 会把新一轮的全部事件过滤掉——表现为手机重连后
 * 永久停在半截答案。故记录 runId，跨轮自动失效。
 */
const sessionEventSeq = new Map<string, { runId: string; seq: number }>();

/**
 * 该会话已消费到的事件序号（无记录或不属于同一轮 run 返回 0 → 全量回放）
 */
export function getAgentLoopSeq(sessionId: string, runId?: string): number {
  const entry = sessionEventSeq.get(sessionId);
  if (!entry) return 0;
  if (runId && entry.runId !== runId) return 0;
  return entry.seq;
}

/**
 * 清空游标：新一轮 run 发起前调用，确保本次的事件不被上一轮游标过滤掉。
 * （也可用于会话全量重载后强制从头重放。）
 */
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
    // 记录游标：断线重连时以 fromSeq 续流（含 frontend.tool.request，它同样推进 seq）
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
  // 新一轮 run 的 seq 从 1 重新开始（服务端 seq 是 per-run 计数），必须丢弃上一轮
  // 遗留的游标，否则本轮若发生断线重连，fromSeq 会把新 run 的全部事件过滤掉。
  resetAgentLoopSeq(params.sessionId);

  await http.interceptFetchByStreamLine('/api/agent-loop/run', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    method: 'POST',
    signal,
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
    const result: any = await getAgentLoopStatusApi({ sessionId });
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
  // 默认以本会话已消费到的 seq 续流；显式传 0 / 未记录过 / 轮次不同则全量回放
  const fromSeq = handlers.fromSeq ?? getAgentLoopSeq(sessionId, handlers.runId);
  const handleLine = makeSseLineHandler(sessionId, handlers);
  await http.interceptSseGet('/api/agent-loop/events', {
    params: { sessionId, ...(fromSeq > 0 ? { fromSeq } : {}) },
    signal,
  }, (line) => {
    handleLine(line);
  });
}

/** attachAgentLoopWithReconnect 的续流结果 */
export interface AgentLoopAttachResult {
  /** 服务端 run 已终态（收到 loop.done / error），无需再补拉 */
  settled: boolean;
  /** 因达到重连上限而放弃 */
  gaveUp: boolean;
}

/**
 * 带断线自动续流的 re-attach。
 *
 * 手机端切后台、锁屏、蜂窝/Wi-Fi 切换都会掐掉 SSE 长连接，而服务端 run 仍在继续
 * （服务端是这条会话的唯一写入者）。原实现掉线即抛错，UI 落到「Agent stopped:
 * connection lost」并永久停在半截答案上。这里按 seq 游标指数退避重连，直到：
 * 看到终态事件 / 服务端探测到 run 已结束 / 达到重试上限。
 *
 * 退避上限与 `utils/reconnecting-event-source.ts` 保持一致（15s）。断网期间不空转，
 * 等浏览器 `online` 事件或超时后再试。
 */
export async function attachAgentLoopWithReconnect(
  sessionId: string,
  handlers: AgentLoopHandlers & {
    /** 最大重连次数（不含首次），默认 6 */
    maxRetries?: number;
    /** 单次等待网络恢复的上限，默认 30s */
    onlineWaitMs?: number;
    /** 每次退避重连前回调（UI 可提示「重连中…」） */
    onRetry?: (info: { attempt: number; delayMs: number }) => void;
    /** 目标 run：与游标记录的轮次不一致时按全量回放（seq 是 per-run 计数） */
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

    // 流结束但未见终态事件：区分「run 确实结束了（服务端已收尾）」与「连接被掐断」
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

/** 'running' 仍在跑 / 'stopped' 已结束 / 'unknown' 探测失败（多为网络未恢复） */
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

/** 断网时等 `online` 事件；超时或无 window 环境直接返回，交由下一轮退避重试 */
function waitForOnline(timeoutMs: number, signal?: AbortSignal): Promise<void> {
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
  await cancelAgentLoop({ sessionId });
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

/** Replay one run's events (or the latest run when runId is omitted). */
export async function getAgentLoopTrace(sessionId: string, runId?: string): Promise<AgentEvent[]> {
  const response = await getAgentLoopTraces({ sessionId, ...(runId ? { runId } : {}) });
  return unwrap<AgentEvent>(response) ?? [];
}
