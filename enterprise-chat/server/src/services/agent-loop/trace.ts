/**
 * Append-only JSONL trace storage, modeled after the Harness
 * session-persistence-jsonl package: every AgentEvent is one line, replay is a
 * file read. Traces live under <cwd>/data/agent-traces/<sessionId>/<runId>.jsonl
 *
 * Writing is OPT-IN via AGENT_LOOP_TRACE=on: the JSONL ledger (streamed deltas
 * + full tool results) grows to tens of MB per session, so by default nothing
 * is written to disk. Replay endpoints (readTrace/listRuns) still work for any
 * traces recorded while the flag was on.
 * @module services/agent-loop/trace
 */

import fs from 'fs';
import path from 'path';
import type { AgentEvent } from './types';

import { DATA_DIR } from '../../constants/paths';

const TRACE_ROOT = path.join(DATA_DIR, 'agent-traces');

/** Trace writing is opt-in: set AGENT_LOOP_TRACE=on to record runs to disk. */
const TRACE_ENABLED = process.env.AGENT_LOOP_TRACE === 'on';

function traceFile(sessionId: string, runId: string): string {
  // sessionId/runId are server-generated or client-provided; sanitize to stop path traversal.
  const safeSession = sessionId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeRun = runId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(TRACE_ROOT, safeSession, `${safeRun}.jsonl`);
}

/** Append one event as a single JSON line (sync writes: traces must survive crashes in order). */
export function appendTraceEvent(event: AgentEvent): void {
  if (!TRACE_ENABLED) return;
  const file = traceFile(event.sessionId, event.runId);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(event) + '\n', 'utf-8');
}

/** Read one run's trace for replay. Missing file means unknown run. */
export function readTrace(sessionId: string, runId: string): AgentEvent[] {
  const file = traceFile(sessionId, runId);
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf-8')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => {
      try {
        return JSON.parse(line) as AgentEvent;
      } catch {
        return null;
      }
    })
    .filter((event): event is AgentEvent => event !== null);
}

/**
 * List run ids recorded for a session, newest first. Run ids are UUIDs whose
 * lexical order says nothing about time, so sort by file mtime instead. The
 * manager keeps at most one live run per session, so mtime order matches the
 * order runs started (and thus the global turn numbering peekLastTurn relies
 * on).
 */
export function listRuns(sessionId: string): string[] {
  const dir = path.join(TRACE_ROOT, sessionId.replace(/[^a-zA-Z0-9_-]/g, '_'));
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((name) => name.endsWith('.jsonl'))
    .map((name) => ({
      name: name.slice(0, -'.jsonl'.length),
      mtimeMs: fs.statSync(path.join(dir, name)).mtimeMs,
    }))
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .map((entry) => entry.name);
}

/**
 * Last `turn` number recorded for a session (scans the newest run's tail).
 * Turns are session-monotonic because the manager enforces one live run per
 * session; new runs continue the numbering.
 */
export function peekLastTurn(sessionId: string): number {
  const runs = listRuns(sessionId);
  for (const runId of runs) {
    const file = traceFile(sessionId, runId);
    if (!fs.existsSync(file)) continue;
    const lines = fs.readFileSync(file, 'utf-8').split('\n').filter((l) => l.trim());
    for (let i = lines.length - 1; i >= 0; i--) {
      try {
        const event = JSON.parse(lines[i]) as AgentEvent;
        if (typeof event.turn === 'number') return event.turn;
      } catch {
        continue;
      }
    }
  }
  return 0;
}
