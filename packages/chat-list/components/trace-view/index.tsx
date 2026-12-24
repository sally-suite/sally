/**
 * Trace view: turn-aware ledger over the server loop's JSONL trace
 * (adapted from DeepSeek Harness ui-trajectory, simplified to our
 * AgentEvent protocol). Read-only; polls while a run is live.
 * @module components/trace-view
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, RefreshCw, Wrench, Bot, User, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { getAgentLoopTrace, listAgentLoopRuns } from 'chat-list/service/agent-loop';
import type { AgentEvent } from 'chat-list/service/agent-loop';
import {
  deriveTraceLayout,
  formatClock,
  formatTokens,
  formatDuration,
  type TraceCell,
  type TraceLayout,
  type TraceToolCell,
} from './layout';
import { cn } from 'chat-list/lib/utils';

const POLL_MS = 3000;
const RESULT_PREVIEW = 2000;

const statusColor: Record<string, string> = {
  running: 'text-amber-500',
  success: 'text-emerald-500',
  failed: 'text-red-500',
};

function prettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function ToolCell({ cell }: { cell: TraceToolCell }) {
  const [open, setOpen] = useState(false);
  const StatusIcon = cell.status === 'running' ? Loader2 : cell.status === 'success' ? CheckCircle2 : XCircle;
  return (
    <div className="text-xs">
      <button
        className="flex items-center gap-1.5 w-full text-left py-0.5 hover:bg-gray-50 dark:hover:bg-accent/50 rounded"
        onClick={() => setOpen(!open)}
      >
        {open ? <ChevronDown size={12} className="text-gray-400 shrink-0" /> : <ChevronRight size={12} className="text-gray-400 shrink-0" />}
        <Wrench size={12} className="text-gray-400 shrink-0" />
        <span className="font-medium text-gray-700 dark:text-foreground">{cell.name}</span>
        <StatusIcon size={12} className={cn('shrink-0', statusColor[cell.status], cell.status === 'running' && 'animate-spin')} />
        <span className="text-gray-400 ml-auto shrink-0">{formatDuration(cell.durationMs)}</span>
      </button>
      {open && (
        <div className="ml-6 mt-1 mb-2 space-y-1">
          {cell.args && (
            <pre className="bg-gray-50 dark:bg-secondary rounded p-1.5 overflow-auto max-h-40 text-[11px] whitespace-pre-wrap break-all">
              {prettyJson(cell.args)}
            </pre>
          )}
          {cell.result !== undefined && (
            <pre className={cn(
              'rounded p-1.5 overflow-auto max-h-56 text-[11px] whitespace-pre-wrap break-all',
              cell.isError ? 'bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300' : 'bg-gray-50 dark:bg-secondary'
            )}>
              {cell.result.slice(0, RESULT_PREVIEW)}{(cell.result.length || 0) > RESULT_PREVIEW ? '\n…(truncated)' : ''}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

function Cell({ cell }: { cell: TraceCell }) {
  if (cell.kind === 'tool') return <ToolCell cell={cell} />;
  if (cell.kind === 'note') {
    return (
      <div className={cn(
        'text-xs py-0.5',
        cell.tone === 'error' ? 'text-red-500' : 'text-gray-500 dark:text-muted-foreground'
      )}>
        {cell.text}
      </div>
    );
  }
  const parts = [
    cell.reasoningChars > 0 ? `reasoning ${cell.reasoningChars} chars` : '',
    `${cell.content.length} chars`,
  ].filter(Boolean).join(' · ');
  return (
    <div className="text-xs py-0.5 text-gray-600 dark:text-foreground flex items-center gap-1.5">
      <Bot size={12} className="text-gray-400 shrink-0" />
      <span className="text-gray-500 dark:text-muted-foreground">llm{cell.step !== undefined ? ` · step ${cell.step}` : ''}</span>
      <span className="text-gray-400">{parts}</span>
    </div>
  );
}
export default function TraceView({ className }: { className?: string }) {
  const plugin = useAgentStore((s) => s.plugin);
  // Resolve the session id exactly like sally-chat's runs do — prefer the
  // plugin's own getServerSessionId() so trace lookup matches what the run
  // wrote, and fall back to the chat id.
  const sessionId = String(
    (plugin as any)?.getServerSessionId?.()
    ?? chatActions.chat?.id
    ?? 'sally-default'
  );

  const [runs, setRuns] = useState<string[]>([]);
  const [runId, setRunId] = useState<string | undefined>();
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());

  const load = useCallback(async (id: string, run: string | undefined, quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const list = await listAgentLoopRuns(id);
      setRuns(list);
      // run === undefined → whole-session view (merge all runs); a specific
      // run id → single-run view. If the selected run was pruned, fall back
      // to the session view.
      const scope = run && list.includes(run) ? [run] : list;
      setRunId(run && scope.length ? run : undefined);
      // Runs are listed newest-first; reverse for chronological order and
      // keep each run's events as-is. seq is per-run (restarts at 1), so it
      // must NOT be used to sort across runs — doing so scrambles the runs
      // together and misattaches tool calls to the wrong turns.
      const ordered = [...scope].reverse();
      const all = await Promise.all(ordered.map((r) => getAgentLoopTrace(id, r)));
      setEvents(all.flat());
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(sessionId, runId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  const layout: TraceLayout | null = useMemo(
    () => (events.length ? deriveTraceLayout(events) : null),
    [events]
  );

  // Poll while the selected run is still live.
  useEffect(() => {
    if (!autoRefresh || !layout?.live || !runId) return;
    const timer = setInterval(() => load(sessionId, runId, true), POLL_MS);
    return () => clearInterval(timer);
  }, [autoRefresh, layout?.live, runId, sessionId, load]);

  const toggleTurn = (index: number) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  return (
    <div className={cn('flex flex-col overflow-hidden', className)}>
      {/* toolbar */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-gray-100 dark:border-border text-xs shrink-0">
        {/* <select
          value={runId ?? ''}
          onChange={(e) => load(sessionId, e.target.value)}
          className="max-w-[240px] bg-transparent border border-gray-200 dark:border-border rounded px-1 py-0.5 text-gray-600 dark:text-foreground"
        >
          {runs.length === 0 && <option value="">no runs recorded</option>}
          <option value="">(whole session)</option>
          {runs.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select> */}
        {layout && (
          <span className="text-gray-400">
            {layout.model}
            {layout.live && <span className="ml-1.5 text-amber-500">● live</span>}
          </span>
        )}
        {layout?.usage && (
          <span
            className="text-[11px] text-gray-400 dark:text-muted-foreground"
            title="token usage across the selected view (input ↑ / output ↓ / model calls)"
          >
            ↑{formatTokens(layout.usage.prompt)} ↓{formatTokens(layout.usage.completion)} · {layout.usage.calls} calls
          </span>
        )}
        {/* <div className="ml-auto flex items-center gap-2">
          <label className="flex items-center gap-1 text-gray-500 dark:text-muted-foreground cursor-pointer">
            <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} className="accent-gray-500" />
            auto
          </label>
          <button
            onClick={() => load(sessionId, runId, true)}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-foreground"
            title="refresh"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </div> */}
      </div>

      {/* ledger */}
      <div className="flex-1 overflow-auto px-3 py-2">
        {error && <div className="text-xs text-red-500 py-2">Failed to load trace: {error}</div>}
        {!error && runs.length === 0 && (
          <div className="text-xs text-gray-400 py-4 text-center">No agent-loop runs recorded for this session yet.</div>
        )}
        {layout && layout.turns.length === 0 && (
          <div className="text-xs text-gray-400 py-4 text-center">No turn events in this run.</div>
        )}
        {layout?.turns.map((turn) => {
          const expanded = turn.index === layout.turns.length || !collapsed.has(turn.index);
          return (
            <div key={turn.index} className="mb-3">
              <button
                className="flex items-center gap-1.5 w-full text-left py-1"
                onClick={() => toggleTurn(turn.index)}
              >
                {expanded ? <ChevronDown size={13} className="text-gray-400" /> : <ChevronRight size={13} className="text-gray-400" />}
                <span className="text-xs font-semibold text-gray-700 dark:text-foreground">Turn {turn.index}</span>
                <span className="text-[11px] text-gray-400">{formatClock(turn.ts)}</span>
                {turn.runLabel && (
                  <span className="text-[10px] px-1.5 rounded bg-gray-100 text-gray-500 dark:bg-secondary dark:text-muted-foreground">
                    {turn.runLabel}
                  </span>
                )}
                {turn.done && (
                  <span className={cn(
                    'text-[11px] px-1.5 rounded-full',
                    turn.done.reason === 'completed' ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                      : turn.done.reason === 'aborted' ? 'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400'
                        : 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400'
                  )}>
                    {turn.done.reason}{turn.done.steps !== undefined ? ` · ${turn.done.steps} steps` : ''}
                  </span>
                )}
                {turn.usage && (
                  <span className="text-[10px] text-gray-400 dark:text-muted-foreground">
                    ↑{formatTokens(turn.usage.prompt)} ↓{formatTokens(turn.usage.completion)}
                  </span>
                )}
              </button>
              {expanded && (
                <div className="ml-4 border-l border-gray-100 dark:border-border pl-2.5 space-y-0.5">
                  {turn.input && (
                    <div className="text-xs py-0.5 flex items-start gap-1.5">
                      <User size={12} className="text-gray-400 mt-0.5 shrink-0" />
                      <span className="text-gray-600 dark:text-foreground whitespace-pre-wrap break-all">{turn.input}</span>
                    </div>
                  )}
                  {turn.cells.map((cell, i) => <Cell key={i} cell={cell} />)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
