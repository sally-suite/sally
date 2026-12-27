/**
 * The `delegate` tool: spawn sub-agent runs for delegated tasks (design:
 * docs/agent-loop-sub-agent-delegate-design.md).
 *
 * One call carries a `tasks` array (max DELEGATE_MAX_TASKS) — N independent child
 * runs, each on its own synthetic session (`${parent}#sub-<runId8>`), fanned
 * out in parallel (§2.7: the ordered scheduler stays untouched; batching is
 * in the tool). The tool PARKS (§6.7 v1: park, not busy-wait) until every
 * child's terminal event, with a join timeout that cancels stragglers, and
 * cascades cancellation to all children when the parent run aborts.
 *
 * Child events are bridged into the parent's stream with a TYPE WHITELIST
 * (token-level deltas stay out — they would flood the parent buffer, whose
 * `BUFFER_MAX` would then evict the parent's own events on reconnect replay).
 * @module services/agent-loop/tools/delegate
 */

import { randomUUID } from 'node:crypto';
import { registerTool } from '../registry';
import type { LoopHandle } from '../loop';
import {
  startRun,
  subscribe,
  cancelRunAnywhere,
  childSessionIdFor,
  countRunningRunsGlobal,
  getMaxRunsPerUser,
} from '../manager';
import { enqueueDelegateJob } from '../delegate-queue';
import { buildChildRunBody, getSubAgent, SUB_AGENTS } from '../sub-agents';
import * as runBus from '../run-bus';
import type { AgentEvent, DelegateTask, RunToolContext } from '../types';
import { DELEGATE_JOIN_TIMEOUT_MS, DELEGATE_MAX_DEPTH, DELEGATE_MAX_TASKS, DELEGATE_SLOTS, SUB_MAX_STEPS, getDelegatePlacement } from '../types';

/** Event types bridged from child runs into the parent stream (§6.1 whitelist). */
const BRIDGED_EVENT_TYPES = new Set<string>([
  'tool.call',
  'tool.result',
  'approval.request',
  'approval.decision',
  'ui.card',
  'loop.done',
  'error',
]);

/** Child-event statuses derived from the child's terminal loop.done. */
type ChildStatus = 'completed' | 'partial' | 'error' | 'cancelled';

interface ChildResult {
  task: string;
  agent: string;
  status: ChildStatus;
  summary: string;
  childSessionId: string;
}

interface ChildHandle {
  childSessionId: string;
  childRunId: string;
  agent: string;
  task: string;
  local: boolean;
  terminal: boolean;
  sawFatalError: boolean;
  resolve: (result: ChildResult) => void;
  promise: Promise<ChildResult>;
  unsubscribe: () => void;
  localHandle?: LoopHandle;
}

/** In-process concurrent local child runs (delegate slots, design §6.5). */
let localDelegateSlotsInUse = 0;

function releaseLocalSlot(): void {
  localDelegateSlotsInUse = Math.max(0, localDelegateSlotsInUse - 1);
}

function statusFromReason(reason: unknown, sawFatalError: boolean): ChildStatus {
  if (sawFatalError) return 'error';
  if (reason === 'completed') return 'completed';
  if (reason === 'max-steps') return 'partial';
  return 'cancelled';
}

registerTool({
  definition: {
    name: 'delegate',
    description:
      'Spawn one or more sub-agent runs to work on delegated tasks. Each sub-agent runs with an independent context (possibly on another server instance) and returns only a final summary. Use for parallel research, bulk exploration, or isolated subtasks. Sub-agents share the project directory: have them write large outputs to files and return only file references plus a short summary.',
    parameters: {
      type: 'object',
      properties: {
        tasks: {
          type: 'array',
          maxItems: DELEGATE_MAX_TASKS,
          description: `Sub-agent tasks. Agent types: ${Object.values(SUB_AGENTS)
            .map((a) => `${a.name} — ${a.description}`)
            .join(' | ')}`,
          items: {
            type: 'object',
            properties: {
              agent: { type: 'string', description: 'Sub-agent type name (explore or worker)' },
              task: {
                type: 'string',
                description: 'Objective, expected output format, tool guidance, task boundary',
              },
              context: { type: 'string', description: 'Optional parent-side context excerpt' },
            },
            required: ['agent', 'task'],
          },
        },
      },
      required: ['tasks'],
    },
  },
  mode: 'server',
  execute: async (args: Record<string, unknown>, signal: AbortSignal, _ui, ctx?: RunToolContext) => {
    const delegate = ctx?.delegate;
    if (!delegate || !ctx) {
      return JSON.stringify({ error: 'delegate is only available inside a running agent loop' });
    }
    const parentSessionId = delegate.parentSessionId;
    const parentRunId = delegate.parentRunId;
    const depth = delegate.depth + 1;

    // Depth gate (§6.5): the sub-agent pools omit `delegate`, so children cannot
    // call it anyway — this is the belt to that braces.
    if (depth > DELEGATE_MAX_DEPTH) {
      return JSON.stringify({ error: `delegate nesting depth ${depth} exceeds the cap (${DELEGATE_MAX_DEPTH})` });
    }

    const rawTasks = args.tasks;
    const taskList: DelegateTask[] = Array.isArray(rawTasks)
      ? (rawTasks as DelegateTask[])
      : rawTasks
        ? [rawTasks as DelegateTask]
        : [];
    const tasks = taskList.filter((t) => t && typeof t.task === 'string' && t.task.trim());
    if (!tasks.length) {
      return JSON.stringify({ error: 'no valid tasks' });
    }
    if (tasks.length > DELEGATE_MAX_TASKS) {
      return JSON.stringify({ error: `too many tasks (${tasks.length} > ${DELEGATE_MAX_TASKS})` });
    }
    for (const t of tasks) {
      if (!getSubAgent(String(t.agent))) {
        return JSON.stringify({
          error: `unknown agent "${String(t.agent)}"; valid: ${Object.keys(SUB_AGENTS).join(', ')}`,
        });
      }
    }

    // Admission check (design §6.5 gap fix): child runs count toward the
    // per-user concurrency cap — the queue worker bypasses the route gate,
    // so the enqueue side must enforce it here.
    const maxRuns = getMaxRunsPerUser();
    if (maxRuns > 0) {
      const running = await countRunningRunsGlobal(ctx.userEmail, parentSessionId);
      if (running.byUser + tasks.length > maxRuns) {
        return JSON.stringify({
          error: `per-user concurrent run limit reached (${running.byUser}/${maxRuns}); retry later or reduce the task list`,
        });
      }
    }

    // Placement (§4.2): local-first; overflow (auto) goes to the Redis queue.
    const placement = getDelegatePlacement();
    const canUseQueue = runBus.busEnabled() && placement === 'auto';

    const children: ChildHandle[] = [];
    const cleanups: (() => void)[] = [];

    const spawnChild = (task: DelegateTask): ChildHandle => {
      const childRunId = randomUUID();
      const childSessionId = childSessionIdFor(parentSessionId, childRunId);
      const agentName = String(task.agent);

      const handleBase: Omit<ChildHandle, 'resolve' | 'promise' | 'unsubscribe'> = {
        childSessionId,
        childRunId,
        agent: agentName,
        task: task.task,
        local: true,
        terminal: false,
        sawFatalError: false,
      };

      let localHandle: LoopHandle | undefined;
      // Placement (§4.2): local/sticky (or no bus) → always local; auto →
      // local-first while the instance still has free delegate slots, else queue.
      const useLocal = !canUseQueue || localDelegateSlotsInUse < DELEGATE_SLOTS;

      // The bridge: whitelist-filter child events, stamp parent fields, hand
      // to the parent loop's stream (seq assigned there).
      const bridge = (event: AgentEvent) => {
        if (!BRIDGED_EVENT_TYPES.has(event.type)) return;
        if (event.type === 'error' && !(event.payload as any)?.fatal) return;
        const bridged = {
          ...event,
          runId: childRunId,
          childSessionId,
          parentRunId,
          depth,
        } as AgentEvent;
        try {
          delegate.adoptChildEvent(bridged);
        } catch {
          // bridging must never break the join
        }
      };

      let resolveRef!: (result: ChildResult) => void;
      const promise = new Promise<ChildResult>((resolve) => { resolveRef = resolve; });

      // Dedup by the CHILD's own seq: the remote path subscribes the live bus
      // channel AND replays the Redis buffer — their overlap must not double-
      // bridge events into the parent stream.
      const seenSeq = new Set<number>();
      const onChildEvent = (event: AgentEvent) => {
        if (typeof event.seq === 'number') {
          if (seenSeq.has(event.seq)) return;
          seenSeq.add(event.seq);
        }
        if (event.type === 'error' && (event.payload as any)?.fatal) {
          childHandle.sawFatalError = true;
        }
        bridge(event);
        if (event.type === 'loop.done') {
          if (childHandle.terminal) return;
          childHandle.terminal = true;
          const p: any = event.payload ?? {};
          resolveRef({
            task: task.task,
            agent: agentName,
            status: statusFromReason(p.reason, childHandle.sawFatalError),
            summary: String(p.content ?? '').slice(0, 6000),
            childSessionId,
          });
        }
      };

      const childHandle: ChildHandle = {
        ...handleBase,
        local: useLocal,
        resolve: resolveRef,
        promise,
        unsubscribe: () => {},
      };

      if (useLocal) {
        localDelegateSlotsInUse += 1;
        cleanups.push(releaseLocalSlot);
        const body = buildChildRunBody({
          childSessionId,
          childRunId,
          parentSessionId,
          parentRunId,
          depth,
          agentName,
          task: task.task,
          ...(task.context ? { context: task.context } : {}),
          ...(delegate.parentConversation ? { parentConversation: delegate.parentConversation } : {}),
          ...(delegate.model ? { model: delegate.model } : {}),
          ...(delegate.provider ? { provider: delegate.provider } : {}),
          ...(delegate.projectRoot ? { projectRoot: delegate.projectRoot } : {}),
          ...(ctx.projectId != null ? { projectId: ctx.projectId } : {}),
          ...(ctx.userEmail ? { userEmail: ctx.userEmail } : {}),
          ...(ctx.permissionMode ? { permissionMode: ctx.permissionMode } : {}),
        });
        localHandle = startRun(body);
        childHandle.localHandle = localHandle;
        // In-process subscription replays the child buffer + live events.
        childHandle.unsubscribe = subscribe(childSessionId, onChildEvent);
        // Safety net: if the child run settles without a loop.done reaching
        // the subscriber (e.g. startup failure before subscribe), resolve via
        // the promise lifecycle.
        localHandle.promise.catch(() => {}).finally(() => {
          if (!childHandle.terminal) {
            childHandle.terminal = true;
            resolveRef({
              task: task.task,
              agent: agentName,
              status: 'error',
              summary: 'child run ended without a terminal event',
              childSessionId,
            });
          }
        });
      } else {
        // Remote placement: subscribe the bus channel FIRST, replay whatever
        // is already buffered, then enqueue — no event can be missed.
        childHandle.unsubscribe = runBus.onEvent(childSessionId, onChildEvent);
        void runBus.readBuffer(childSessionId).then((events) => {
          for (const event of events) onChildEvent(event);
        });
        void enqueueDelegateJob({
          childSessionId,
          childRunId,
          parentSessionId,
          parentRunId,
          parentInstanceId: runBus.INSTANCE_ID,
          agent: agentName,
          task: task.task,
          ...(task.context ? { context: task.context } : {}),
          ...(delegate.parentConversation ? { parentConversation: delegate.parentConversation } : {}),
          depth,
          ...(delegate.model ? { model: delegate.model } : {}),
          ...(delegate.provider ? { provider: delegate.provider } : {}),
          ...(delegate.projectRoot ? { projectRoot: delegate.projectRoot } : {}),
          ...(ctx.projectId != null ? { projectId: ctx.projectId } : {}),
          ...(ctx.userEmail ? { userEmail: ctx.userEmail } : {}),
          ...(ctx.permissionMode ? { permissionMode: ctx.permissionMode } : {}),
          maxSteps: getSubAgent(agentName)?.maxSteps ?? SUB_MAX_STEPS,
          enqueuedAt: new Date().toISOString(),
        });
      }
      return childHandle;
    };

    let timeoutTimer: NodeJS.Timeout | undefined;
    try {
      for (const task of tasks) {
        children.push(spawnChild(task));
      }

      const joinAll = Promise.all(children.map((c) => c.promise));
      const timedOut = new Promise<'timeout'>((resolve) => {
        timeoutTimer = setTimeout(() => resolve('timeout'), DELEGATE_JOIN_TIMEOUT_MS);
        timeoutTimer.unref?.();
      });
      const aborted = new Promise<never>((_, reject) => {
        const onAbort = () => reject(Object.assign(new Error('delegate join aborted'), { name: 'AbortError' }));
        if (signal.aborted) onAbort();
        else signal.addEventListener('abort', onAbort, { once: true });
      });

      let raceOutcome: 'joined' | 'timeout' | undefined;
      try {
        raceOutcome = await Promise.race([joinAll.then(() => 'joined' as const), timedOut, aborted]);
      } catch (err: any) {
        // Parent aborted (§6.3 级联取消): cancel every live child, then
        // rethrow — the parent loop's abort path takes over from here.
        await cancelAllChildren(children, ctx);
        throw err;
      }

      if (raceOutcome === 'timeout') {
        // Join timeout (§6.3): cancel stragglers; finished children keep their
        // results, unfinished ones report partial/cancelled.
        await cancelAllChildren(children, ctx);
        for (const child of children) {
          if (!child.terminal) {
            child.terminal = true;
            child.resolve({
              task: child.task,
              agent: child.agent,
              status: 'partial',
              summary: `join timed out after ${DELEGATE_JOIN_TIMEOUT_MS / 60000} min — cancelled`,
              childSessionId: child.childSessionId,
            });
          }
        }
      }

      const results = await joinAll;
      return JSON.stringify({ results });
    } finally {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      for (const child of children) {
        try {
          child.unsubscribe();
        } catch { /* ignore */ }
      }
      for (const cleanup of cleanups) cleanup();
      // Last-resort cascade: anything still alive (edge paths) gets cancelled
      // so no child outlives its parent (v1 强制 join guarantee, §6.3).
      await cancelAllChildren(children, ctx);
    }
  },
});

/** Cancel every not-yet-terminal child (best effort, cross-instance). */
async function cancelAllChildren(children: ChildHandle[], ctx?: RunToolContext): Promise<void> {
  await Promise.allSettled(
    children
      .filter((c) => !c.terminal)
      .map((c) => cancelRunAnywhere(c.childSessionId, ctx?.userEmail)),
  );
}
