/**
 * Trace event → turn-grouped ledger layout (adapted from DeepSeek Harness
 * ui-trajectory/layout.ts). Pure functions over AgentEvent[] from the server
 * JSONL trace; no React imports so it can be unit-tested in isolation.
 * @module components/trace-view/layout
 */

import type { AgentEvent } from 'chat-list/service/agent-loop';

export type TraceCellStatus = 'running' | 'success' | 'failed';

export interface TraceLlmCell {
  kind: 'llm';
  step?: number;
  /** Accumulated streamed content (final on message.complete). */
  content: string;
  reasoningChars: number;
  ts: string;
}

export interface TraceToolCell {
  kind: 'tool';
  callId: string;
  name: string;
  args: string;
  mode?: string;
  result?: string;
  isError?: boolean;
  durationMs?: number;
  status: TraceCellStatus;
  ts: string;
}

export interface TraceNoteCell {
  kind: 'note';
  text: string;
  tone: 'info' | 'error' | 'done';
  ts: string;
}

export type TraceCell = TraceLlmCell | TraceToolCell | TraceNoteCell;

export interface TraceTurn {
  index: number;
  input: string;
  ts: string;
  cells: TraceCell[];
  done?: { reason: string; steps?: number };
  /** Run boundary label when this turn starts a new server run. */
  runLabel?: string;
  /** Token usage accumulated from this turn's model calls. */
  usage?: { prompt: number; completion: number; total: number; calls: number };
}

export interface TraceUsage {
  prompt: number;
  completion: number;
  total: number;
  calls: number;
}

export interface TraceLayout {
  turns: TraceTurn[];
  model?: string;
  tools?: string[];
  /** Token usage summed across all turns in the view. */
  usage?: TraceUsage;
  /** True when the last event is not a terminal one (run still live). */
  live: boolean;
}

/** Collapse an event stream into turn-grouped cells. */
export function deriveTraceLayout(events: AgentEvent[]): TraceLayout {
  const turns: TraceTurn[] = [];
  let turn: TraceTurn | null = null;
  let model: string | undefined;
  let tools: string[] | undefined;
  let openLlm: TraceLlmCell | null = null;
  let pendingRunLabel: string | undefined;

  const ensureTurn = (): TraceTurn => {
    if (!turn) {
      turn = { index: turns.length + 1, input: '', ts: '', cells: [] };
      turns.push(turn);
    }
    return turn;
  };

  const pushLlm = (): TraceLlmCell => {
    const c: TraceLlmCell = { kind: 'llm', step: undefined, content: '', reasoningChars: 0, ts: '' };
    ensureTurn().cells.push(c);
    openLlm = c;
    return c;
  };

  for (const event of events) {
    const ts = event.ts || '';
    switch (event.type) {
      case 'run.start': {
        model = event.payload?.model;
        tools = event.payload?.tools;
        pendingRunLabel = `run ${String(event.runId).slice(0, 8)} · ${event.payload?.model ?? ''}`;
        break;
      }
      case 'turn.start': {
        openLlm = null;
        turn = {
          index: turns.length + 1,
          input: String(event.payload?.userInput ?? '').trim(),
          ts,
          cells: [],
          ...(pendingRunLabel ? { runLabel: pendingRunLabel } : {}),
        };
        pendingRunLabel = undefined;
        turns.push(turn);
        break;
      }
      case 'step.start': {
        // A new step starts a fresh llm cell only when the previous one has
        // content; otherwise deltas keep flowing into the open cell.
        if (openLlm && openLlm.content) openLlm = null;
        break;
      }
      case 'reasoning.delta': {
        const cell = openLlm ?? pushLlm();
        cell.ts = cell.ts || ts;
        cell.step = cell.step ?? event.step;
        cell.reasoningChars += String(event.payload?.delta ?? '').length;
        break;
      }
      case 'message.delta': {
        const cell = openLlm ?? pushLlm();
        cell.ts = cell.ts || ts;
        cell.step = cell.step ?? event.step;
        cell.content += String(event.payload?.delta ?? '');
        break;
      }
      case 'message.complete': {
        const cell = openLlm ?? pushLlm();
        cell.ts = cell.ts || ts;
        cell.step = cell.step ?? event.step;
        if (typeof event.payload?.content === 'string') {
          cell.content = event.payload.content;
        }
        openLlm = null;
        break;
      }
      case 'tool.call':
      case 'frontend.tool.request': {
        openLlm = null;
        ensureTurn().cells.push({
          kind: 'tool',
          callId: String(event.payload?.callId ?? ''),
          name: String(event.payload?.name ?? 'tool'),
          args: String(event.payload?.arguments ?? ''),
          mode: event.payload?.mode,
          status: 'running',
          ts,
        });
        break;
      }
      case 'tool.result': {
        const callId = String(event.payload?.callId ?? '');
        const cell = ensureTurn().cells.find(
          (c): c is TraceToolCell => c.kind === 'tool' && c.callId === callId
        );
        if (cell) {
          cell.result = String(event.payload?.content ?? '');
          cell.isError = event.payload?.isError === true;
          cell.durationMs = event.payload?.durationMs;
          cell.status = cell.isError ? 'failed' : 'success';
        }
        break;
      }
      case 'ui.card': {
        openLlm = null;
        ensureTurn().cells.push({
          kind: 'note',
          text: `card "${event.payload?.card}" shown${event.payload?.title ? ` — ${String(event.payload.title).slice(0, 80)}` : ''}`,
          tone: 'info',
          ts,
        });
        break;
      }
      case 'usage': {
        const t = ensureTurn();
        const p = Number(event.payload?.promptTokens ?? 0);
        const c = Number(event.payload?.completionTokens ?? 0);
        const total = Number(event.payload?.totalTokens ?? p + c);
        if (!t.usage) t.usage = { prompt: 0, completion: 0, total: 0, calls: 0 };
        t.usage.prompt += p;
        t.usage.completion += c;
        t.usage.total += total;
        t.usage.calls += 1;
        break;
      }
      case 'loop.done': {
        openLlm = null;
        const t = ensureTurn();
        t.done = {
          reason: String(event.payload?.reason ?? 'unknown'),
          steps: event.payload?.steps,
        };
        break;
      }
      case 'error': {
        openLlm = null;
        ensureTurn().cells.push({
          kind: 'note',
          text: String(event.payload?.message ?? 'unknown error'),
          tone: 'error',
          ts,
        });
        break;
      }
      default:
        break;
    }
  }

  const last = events[events.length - 1];
  const usage: TraceUsage | undefined = turns.some((t) => t.usage)
    ? turns.reduce<TraceUsage>(
        (acc, t) => {
          if (t.usage) {
            acc.prompt += t.usage.prompt;
            acc.completion += t.usage.completion;
            acc.total += t.usage.total;
            acc.calls += t.usage.calls;
          }
          return acc;
        },
        { prompt: 0, completion: 0, total: 0, calls: 0 },
      )
    : undefined;
  return { turns, model, tools, usage, live: events.length > 0 && last.type !== 'loop.done' };
}

/** Compact duration formatter: 830ms / 12.4s / 1m02s. */
export function formatDuration(ms?: number): string {
  if (ms === undefined || ms === null) return '';
  if (ms < 1000) return `${Math.max(0, Math.round(ms))}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const m = Math.floor(ms / 60_000);
  const s = Math.round((ms % 60_000) / 1000);
  return `${m}m${String(s).padStart(2, '0')}s`;
}

/** HH:MM:SS from an ISO ts (or empty string when missing). */
export function formatClock(ts: string): string {
  if (!ts) return '';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return '';
  return d.toTimeString().slice(0, 8);
}

/** Compact token count: 1234 → 1.2k. */
export function formatTokens(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(Math.round(n));
}