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
 * Run one agent-loop turn on the server and stream its events. Resolves when
 * the run ends (loop.done / error / connection closed).
 */
export async function runAgentLoop(params: RunAgentLoopParams, handlers: AgentLoopHandlers = {}): Promise<void> {
  const { onEvent, onFrontendTool, signal } = handlers;

  const seenRunIds = new Set<string>();
  let currentEventName = '';

  await http.interceptFetchByStreamLine('/api/agent-loop/run', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    method: 'POST',
    signal,
  }, async (done, line) => {
    if (done) return;
    const parsed = parseSseLine(line);
    if (parsed.event) {
      currentEventName = parsed.event;
      return;
    }
    if (parsed.data === undefined) return;

    if (currentEventName === 'run') {
      // run announcement: { runId } — remember it for /respond correlation.
      seenRunIds.add(parsed.data.runId);
      onEvent?.({
        seq: 0, sessionId: params.sessionId, runId: parsed.data.runId,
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
