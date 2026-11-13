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

  await http.interceptFetchByStreamLine('/api/agent-loop/run', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    method: 'POST',
    signal,
  }, async (done, line) => {
    if (done) return;
    // TODO(temp-diag): streaming symptom debugging — remove once confirmed.
    if (line.startsWith('data:')) {
      const t = Date.now() % 100000;
      try {
        const d = JSON.parse(line.slice(5).trim());
        console.warn(`[agent-loop:diag] line @${t}`, d.type, d.payload?.msgId ?? '');
      } catch { /* ignore */ }
    }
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
  handlers: AgentLoopHandlers = {}
): Promise<void> {
  const { signal } = handlers;
  const handleLine = makeSseLineHandler(sessionId, handlers);
  await http.interceptSseGet('/api/agent-loop/events', {
    params: { sessionId },
    signal,
  }, (line) => {
    // TODO(temp-diag): streaming symptom debugging — remove once confirmed.
    if (line.startsWith('data:')) {
      const t = Date.now() % 100000;
      try {
        const d = JSON.parse(line.slice(5).trim());
        console.warn(`[agent-loop:diag] attach line @${t}`, d.type, d.payload?.msgId ?? '');
      } catch { /* ignore */ }
    }
    handleLine(line);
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
