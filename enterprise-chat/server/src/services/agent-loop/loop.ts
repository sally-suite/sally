/**
 * The agent loop: one turn per user input, one step per model call. Derived
 * from the DeepSeek Harness ReactLoopAgent structure (turn/step boundaries,
 * ordered tool scheduling, event emission per boundary) but implemented
 * directly against an OpenAI-compatible API with no Cordis dependency.
 *
 * Every state change is emitted as an AgentEvent: streamed to the subscriber,
 * and appended to the JSONL trace.
 * @module services/agent-loop/loop
 */

import { randomUUID } from 'node:crypto';
import { getTool, resolveToolsForSession, buildRegistryInstruction, listCatalog } from './registry';
import { getDynamicState, loadDynamicState } from './dynamic-state';
import { markToolUsed } from './tools/siege';
import { buildUserMemorySummary } from '../../service/memories';
import { listDirSkills, SKILLS_DIR, PROJECT_SKILLS_DIR_NAME } from '../../service/skills-dir';
import { refreshMcpTools } from './tools/mcp';
import { ToolUi } from './types';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createEnterprisePathSandbox, runInAgentContext } from 'agent-loop-sandbox';
import { waitForFrontendResult, settleFrontendRequest } from './pending';
import {
  isApprovalDisabled,
  resolvePermissionMode,
  rememberAllowedCommand,
  rememberRunApproval,
  rememberablePrefixes,
  type ApprovalDecision,
  type ApprovalToolRequest,
} from './permissions';
import { streamLlm } from './llm';
import { appendTraceEvent, peekLastTurn } from './trace';
import { recordUsage } from '../../service/usage';
import { recordLlmCall } from '../../service/llm-call';
import { recordErrorLog } from '../../service/error-log';
// Side-effect import: registers the built-in tools into the registry.
import './tools';
import type {
  AgentEvent,
  AgentRunBody,
  LoopMessage,
  RunToolContext,
  ToolCallBlock,
  ToolDefinition,
} from './types';
import { DEFAULT_MAX_STEPS, FORK_CONTEXT_MAX_MESSAGES, FORK_CONTEXT_MAX_TOTAL_CHARS } from './types';
import { SAFETY_SECTION, OUTPUT_FORMAT_SECTION } from './prompt-modules';

const DEFAULT_MODEL = process.env.AGENT_LOOP_MODEL || 'deepseek-chat';

/** Cap for a single tool result pushed into the model context. */
export const TOOL_RESULT_CAP = 8000;
/** After N recent tool messages are kept whole, older ones are squeezed. */
const COMPACT_KEEP_RECENT = 3;
/** Cap applied to tool messages older than the recent window. */
const COMPACT_OLD_CAP = 1000;
/** How long an unanswered approval request waits before auto-rejecting. */
const APPROVAL_TIMEOUT_MS = 120_000;
/**
 * Low-budget reminder window: 10% of the run's step budget, clamped to
 * [3, 10] — proportional so a bigger admin-configured budget widens the
 * warning horizon, while small budgets don't end up warned from step one.
 */
function stepBudgetWarnAt(maxSteps: number): number {
  return Math.min(Math.max(Math.ceil(maxSteps * 0.1), 3), 10);
}
const VALID_APPROVAL_DECISIONS: ApprovalDecision[] = ['allow-once', 'allow-always', 'allow-run', 'reject'];

/** Project memory file at the project root (team-shared, injected into the prompt). */
const PROJECT_MEMORY_FILE = 'AGENTS.md';
/** Cap for the AGENTS.md text injected into the system prompt. */
const PROJECT_MEMORY_CAP = 6000;

/**
 * Read the project memory file (`<projectRoot>/AGENTS.md`). Returns '' when
 * there is no project, the file is missing/empty, or it cannot be read.
 */
async function readProjectMemory(projectRoot: string | null): Promise<string> {
  if (!projectRoot) return '';
  try {
    const raw = (await fs.readFile(path.join(projectRoot, PROJECT_MEMORY_FILE), 'utf-8')).trim();
    if (!raw) return '';
    const content = raw.length > PROJECT_MEMORY_CAP
      ? `${raw.slice(0, PROJECT_MEMORY_CAP)}\n[... truncated, ${raw.length - PROJECT_MEMORY_CAP} chars omitted — file_read the whole file if you need the rest]`
      : raw;
    return `### Project memory (${PROJECT_MEMORY_FILE})\n${content}`;
  } catch {
    return '';
  }
}

/** Truncate over-long content with an explicit omission note. */
export function truncateToolContent(content: string, cap = TOOL_RESULT_CAP): string {
  if (content.length <= cap) return content;
  return `${content.slice(0, cap)}\n[... truncated, ${content.length - cap} chars omitted]`;
}

/**
 * In-run context hygiene, applied before each model call: every tool result
 * is capped, and tool results older than the recent window are squeezed to a
 * small stub (the full originals still live in the trace). Mutates in place.
 */
export function compactToolResults(messages: LoopMessage[]): void {
  const toolIdx: number[] = [];
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (m.role === 'tool') {
      m.content = truncateToolContent(m.content);
      toolIdx.push(i);
    }
  }
  const cutoff = toolIdx.length - COMPACT_KEEP_RECENT;
  for (let k = 0; k < cutoff; k++) {
    const m = messages[toolIdx[k]];
    if (m.content.length > COMPACT_OLD_CAP) {
      m.content = truncateToolContent(m.content, COMPACT_OLD_CAP);
    }
  }
}

/**
 * Build the fork snapshot handed to forked children (design §5.3): a copy
 * of the parent run's CURRENT message array — system message + full history —
 * with the task message appended later (buildChildTaskPrompt). Rules:
 *
 * 1. TRAILING CUT: drop everything from the last assistant(tool_calls) message
 *    onward — that message is the in-flight fork call itself (plus any same-turn
 *    tool results pushed before it executed). OpenAI protocol requires tool_calls
 *    to be followed by their tool messages; copying them without the results
 *    would produce an invalid sequence. The cut yields exactly the clean history
 *    as of the end of the previous turn. v2.3: the dispatch message's TEXT is
 *    preserved (tool_calls stripped) — models typically write the plan/overview
 *    ("dispatching agents for sections 2/3/4…") alongside the fork call, and
 *    that overview is exactly what forked children must inherit.
 * 2. KEEP everything else verbatim — including assistant `reasoning_content`
 *    and `[Step budget]` nudges (v2.4 cache alignment). Both are part of the
 *    parent's cached request prefix; stripping either forks the prefix at its
 *    first occurrence and forfeits the child's first-call prompt-cache hit.
 *    The task prompt (buildChildTaskPrompt) tells the child the nudges belong
 *    to the parent run. The source array is already compacted in place by
 *    compactToolResults before each model call, so tool results arrive squeezed.
 * 3. CAP: drop oldest non-system messages beyond FORK_CONTEXT_MAX_MESSAGES /
 *    FORK_CONTEXT_MAX_TOTAL_CHARS.
 */
export function buildForkMessages(messages: LoopMessage[]): LoopMessage[] {
  // 1. trailing cut
  let end = messages.length;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'assistant' && messages[i].tool_calls?.length) {
      end = i;
      break;
    }
  }
  let forked = messages.slice(0, end);
  // v2.3: keep the dispatch message's text content (tool_calls stripped — an
  // assistant message with plain content is protocol-valid). Without this the
  // "output the overview/outline BEFORE dispatching" pattern breaks whenever
  // the model writes the overview in the same message as the fork call.
  const dispatchContent = end < messages.length ? messages[end]?.content : undefined;
  if (
    (typeof dispatchContent === 'string' && dispatchContent.trim()) ||
    (Array.isArray(dispatchContent) && dispatchContent.length)
  ) {
    forked = [...forked, { role: 'assistant', content: dispatchContent }];
  }
  // 2. verbatim (reasoning_content + step-budget nudges stay — see JSDoc)
  // 3. caps (system message at index 0 is kept)
  let body = forked.filter((m) => m.role !== 'system');
  const system = forked.filter((m) => m.role === 'system');
  if (body.length > FORK_CONTEXT_MAX_MESSAGES) body = body.slice(-FORK_CONTEXT_MAX_MESSAGES);
  const totalChars = () => body.reduce((n, m) => n + String(m.content ?? '').length, 0);
  while (body.length > 1 && totalChars() > FORK_CONTEXT_MAX_TOTAL_CHARS) {
    body = body.slice(1);
  }
  return [...system, ...body];
}

type Subscriber = (event: AgentEvent) => void;

export interface LoopHandle {
  runId: string;
  promise: Promise<void>;
  abort: AbortController;
}

export class AgentLoop {
  private seq = 0;
  private readonly sessionId: string;
  private readonly runId: string;
  private readonly subscriber: Subscriber;
  /** Current tool definitions exposed to the model; rebuilt when siege changes the installed set. */
  private toolDefinitions: ToolDefinition[] = [];
  /** Name pool declared by the client for this run (siege install pool). */
  private toolPool: string[] = [];
  /** v2.4 fork cache alignment: names this run may EXECUTE (resolved whitelist). */
  private allowedToolNames: Set<string> = new Set();
  /** v2.4 fork cache alignment: visible defs are the inherited parent set (forked child). */
  private inheritToolsMode = false;
  /** Per-run user email, used to attribute usage records. */
  private userEmail: string | undefined;
  /** Sub-agent fork: 'sub' runs are forked children (usage attribution, prompt rules). */
  private runKind: 'main' | 'sub' = 'main';
  /** Sub-agent fork: nesting depth of this run (0 = main). */
  private depth = 0;
  /**
   * Persisted-message id allocation. The loop is the single source of truth
   * for chat message ids so the server-side background persister, the live
   * SSE client, and a re-attaching client all derive the SAME ids from the
   * same event stream — that is what makes re-attach merge dedupable.
   */
  private bubbleSeq = 0;
  private uiCardSeq = 0;
  private currentBubbleId: string | null = null;

  constructor(sessionId: string, subscriber: Subscriber, runId?: string) {
    this.sessionId = sessionId;
    this.runId = runId || randomUUID();
    this.subscriber = subscriber;
  }

  private get idPrefix(): string {
    return this.runId.slice(0, 8);
  }

  /** Stable id of the currently open assistant text bubble; lazily allocated. */
  private ensureBubbleId(turn?: number): string {
    if (!this.currentBubbleId) {
      this.currentBubbleId = `msg-${this.idPrefix}-${turn ?? 0}-${++this.bubbleSeq}`;
    }
    return this.currentBubbleId;
  }

  /** Close the open text bubble: a tool call splits the assistant output. */
  private closeBubble(): void {
    this.currentBubbleId = null;
  }

  /** Stable chat-message id for a tool-call card (derived from the call id). */
  private toolMsgId(callId: string): string {
    return `tool-${this.idPrefix}-${callId}`;
  }

  /** Stable chat-message id for a ui.card render. */
  private nextUiCardId(): string {
    return `ui-${this.idPrefix}-${++this.uiCardSeq}`;
  }

  get id(): string {
    return this.runId;
  }

  /**
   * Emit one event: assign seq, append to trace (except `error` events),
   * push to the live subscriber.
   *
   * Error events are NOT written to the JSONL trace — all agent-loop errors
   * go to the error_logs table instead (via recordErrorLog), so the admin
   * error console is the single place to find them.
   */
  private emit<P>(type: AgentEvent['type'], payload: P, turn?: number, step?: number): AgentEvent<P> {
    const event: AgentEvent<P> = {
      seq: ++this.seq,
      sessionId: this.sessionId,
      runId: this.runId,
      ts: new Date().toISOString(),
      type,
      ...(turn !== undefined ? { turn } : {}),
      ...(step !== undefined ? { step } : {}),
      payload,
    };
    if (type === 'error') {
      // To error_logs, not to the trace. Fire-and-forget: recording must not
      // break the run.
      recordErrorLog({
        email: this.userEmail ?? '',
        method: 'POST',
        path: '/api/agent-loop/run',
        statusCode: 500,
        error: new Error(String((payload as any)?.message ?? 'agent loop error')),
        requestBody: {
          sessionId: this.sessionId,
          runId: this.runId,
          turn,
          step,
          payload,
        },
      }).catch(() => {});
    } else {
      try {
        appendTraceEvent(event as AgentEvent);
      } catch (error) {
        // Audit integrity (Harness invariant: the audit pair is what makes a
        // decision verifiable — a trace append failure must stay visible, not
        // silently drop): surface it into error_logs so the admin console
        // shows audit gaps instead of only a server console line.
        console.error('[agent-loop] trace append failed', error);
        recordErrorLog({
          email: this.userEmail ?? '',
          method: 'POST',
          path: '/api/agent-loop/trace',
          statusCode: 500,
          error: error instanceof Error ? error : new Error(String(error)),
          requestBody: { sessionId: this.sessionId, runId: this.runId, type, seq: event.seq },
        }).catch(() => {});
      }
    }
    this.subscriber(event as AgentEvent);
    return event;
  }

  /**
   * Sub-agent fork (design §6.1): stamp one externally-produced (child-run)
   * event into THIS run's stream — allocate the parent-stream seq, rewrite the
   * sessionId, push to the live subscriber. Deliberately does NOT append to
   * the parent trace (the child instance writes its own trace file) and does
   * NOT run the error-log branch: the event was already accounted for by the
   * child loop that produced it.
   */
  adoptExternalEvent(event: AgentEvent): AgentEvent {
    const bridged = {
      ...event,
      seq: ++this.seq,
      sessionId: this.sessionId,
    } as AgentEvent;
    this.subscriber(bridged);
    return bridged;
  }

  /**
   * Run the loop to completion. Resolves when the turn ends; the `loop.done`
   * event carries the final outcome.
   */
  async run(body: AgentRunBody, signal: AbortSignal): Promise<void> {
    const maxSteps = body.maxSteps ?? DEFAULT_MAX_STEPS;
    this.stepBudget = maxSteps;
    this.lastBudgetWarnRemaining = 0;
    const model = body.model || DEFAULT_MODEL;
    this.runKind = body.runKind === 'sub' ? 'sub' : 'main';
    this.depth = Number(body.depth ?? 0) || 0;
    // Per-run user context, handed to server tools (builtin MCP services use
    // it to resolve per-user configuration). userEmail is injected by the route.
    // sessionId/toolPool let the siege tool mutate per-session lazy-tool state.
    const toolCtx: RunToolContext = {
      userEmail: body.userEmail,
      projectId: body.projectId,
      sessionId: this.sessionId,
      toolPool: body.tools,
      // Server-side governance switch: full-access downgrades to manual
      // unless SHELL_ALLOW_FULL_ACCESS=true (real env switch, not version
      // string).
      permissionMode: await resolvePermissionMode(body.permissionMode),
    };
    this.toolPool = body.tools ?? [];
    this.userEmail = body.userEmail;
    let startupFailed = false;
    // Recent memory notes (user_memories DB store, per-user) as a lightweight
    // prompt section.
    try {
      this.memorySummarySection = await buildUserMemorySummary(body.userEmail, 5);
    } catch {
      this.memorySummarySection = '';
    }
    // Local skill catalog (~/.Sally/skills) for the prompt's Skills section.
    // Refreshed again after siege skill install/delete within the run.
    try {
      this.skillCatalog = (await listDirSkills()).map((s) => ({ name: s.name, description: s.description }));
    } catch {
      this.skillCatalog = [];
    }
    // Project context: the run's project root and project-level skills
    // (<root>/skills); the memory file is read when the prompt is assembled.
    // Non-fatal — no project just drops the project prompt section.
    this.projectRoot =
      body.projectRoot && path.isAbsolute(body.projectRoot) ? path.resolve(body.projectRoot) : null;
    this.projectSkillsDir = this.projectRoot
      ? path.join(this.projectRoot, PROJECT_SKILLS_DIR_NAME)
      : null;
    try {
      this.projectSkillCatalog = this.projectSkillsDir
        ? (await listDirSkills(this.projectSkillsDir)).map((s) => ({ name: s.name, description: s.description }))
        : [];
    } catch {
      this.projectSkillCatalog = [];
    }

    const { definitions: serverDefs } = await (async () => {
      // Non-fatal: MCP bridge refresh may be slow (lazy server start) or fail
      // entirely; builtin tools must keep working when the gateway is down.
      try {
        await refreshMcpTools(false, body.userEmail);
      } catch (err: any) {
        console.warn('[agent-loop] MCP tool refresh failed:', err?.message ?? err);
      }
      // Lazy loading: default tools + siege + whatever the session has
      // installed via siege so far (per-session state, DB-backed). Warm the
      // per-session state cache from the DB before resolving.
      await loadDynamicState(this.sessionId);
      const state = getDynamicState(this.sessionId);
      const { definitions } = resolveToolsForSession(this.toolPool, state);
      this.toolDefinitions = definitions;
      console.log(
        `[agent-loop] lazy tool resolution: session=${this.sessionId} ` +
        `pool=[${this.toolPool.join(',')}] ` +
        `dynamicTools=[${state.dynamicTools.join(',')}] ` +
        `exposed=${definitions.length} [${definitions.map((d) => d.name).join(',')}]`
      );
      return { definitions };
    })().catch((error: any) => {
      // Startup failure (dynamic-state DB, tool registry, ...): before this
      // catch the rejection was swallowed by manager's promise.catch(() => {})
      // — no SSE event, no error log. Settle the run visibly instead.
      // emit('error') records into error_logs (not the JSONL trace).
      console.error('[agent-loop] startup failed', error);
      this.emit('error', {
        message: String(error?.message ?? error),
        fatal: true,
        phase: 'startup',
        model: body.model,
        provider: body.provider,
        tools: [...this.toolPool],
      });
      this.emit('loop.done', { reason: 'aborted', steps: 0, content: '', msgId: undefined, noticeMsgId: this.nextUiCardId() });
      startupFailed = true;
      return { definitions: [] };
    });
    // Do not fall through to a tool-less model loop when startup failed.
    if (startupFailed) return;
    const frontendDefs = body.frontendTools ?? [];
    const frontendByName = new Map(frontendDefs.map((definition) => [definition.name, definition]));

    // v2.4 fork cache alignment: executable set = what this run's own pool
    // resolution yields (captured BEFORE the inherited override below — for
    // forked children this is the preset whitelist that executeCall gates on).
    this.allowedToolNames = new Set(this.toolDefinitions.map((d) => d.name));
    // Forked children replay the parent's EXACT model-visible tool definitions
    // so their first request serializes byte-identically to the parent's last
    // call (prompt-cache prefix match). Visibility ≠ executability: non-preset
    // tools are rejected by the whitelist gate in executeCall.
    if (Array.isArray(body.inheritTools) && body.inheritTools.length) {
      this.inheritToolsMode = true;
      this.toolDefinitions = [...body.inheritTools];
      console.log(
        `[agent-loop] fork-inherited tool definitions: exposed=${this.toolDefinitions.length} ` +
        `(execution whitelist: ${this.allowedToolNames.size})`
      );
    }

    const messages: LoopMessage[] = [];
    if (body.instruction) {
      messages.push({ role: 'system', content: await this.buildSystemPrompt(body) });
    }
    messages.push(...body.messages);

    // Turns are session-global: continue the numbering from the previous run
    // so the trace reads as one increasing ledger across user inputs.
    const turn = peekLastTurn(body.sessionId) + 1;
    this.emit('run.start', { model, tools: [...this.toolDefinitions.map((d) => d.name), ...frontendByName.keys()], maxSteps, runKind: this.runKind }, turn);
    this.emit('turn.start', { userInput: body.messages.at(-1)?.content ?? '' }, turn);

    if (!body.projectRoot) {
      this.emit('error', {
        message: 'projectRoot is required (resolve project directory server-side)',
        fatal: true,
        phase: 'startup',
      });
      this.emit('loop.done', { reason: 'aborted', steps: 0, content: '', msgId: this.currentBubbleId ?? undefined, noticeMsgId: this.nextUiCardId() }, turn);
      return;
    }
    // Sub-agent fork: hand the fork tool the parent-run coordination handles
    // (bridge into this run's event stream + the model/sandbox context the
    // child body inherits). projectRoot is resolved by this point. The LIVE
    // messages array is passed by reference — the fork tool snapshots it at
    // execute time (buildForkMessages), so the copy reflects everything the
    // parent has learned this run, and the trailing assistant(tool_calls)
    // message (the fork call itself) is cut there.
    toolCtx.fork = {
      parentRunId: this.runId,
      parentSessionId: this.sessionId,
      depth: this.depth,
      model,
      provider: body.provider,
      projectRoot: body.projectRoot,
      forkMessages: messages,
      // Live view, read at fork-execute time so mid-run siege refreshes are
      // reflected — the child replays it verbatim for prefix-cache alignment.
      getTools: () => [...this.toolDefinitions, ...frontendDefs],
      adoptChildEvent: (event: AgentEvent) => this.adoptExternalEvent(event),
    };
    const agentStore = {
      paths: createEnterprisePathSandbox(body.projectRoot, {
        realpathSync: fsSync.realpathSync,
        // Shared server store the agent may read AND write: skills can be
        // installed (siege) and created/modified by the agent during runs.
        // Project-member permissions are enforced at the API layer.
        extraRoots: [SKILLS_DIR],
      }),
      model: { provider: body.provider, model },
    };

    await runInAgentContext(agentStore, async () => {
    let step = 0;
    let lastContent = '';
    let doneReason: 'completed' | 'max-steps' | 'aborted' = 'completed';

    try {
      while (step < maxSteps) {
        step += 1;
        this.emit('step.start', { model }, turn, step);
        if (signal.aborted) {
          doneReason = 'aborted';
          break;
        }

        // Low-budget reminder: appended at the messages tail (never by
        // rewriting the system prompt) so the cached prompt prefix survives.
        const remaining = maxSteps - step;
        if (remaining > 0 && remaining <= stepBudgetWarnAt(maxSteps) && remaining !== this.lastBudgetWarnRemaining) {
          this.lastBudgetWarnRemaining = remaining;
          const guidance = remaining <= 2
            ? 'These are the final rounds. If the task cannot be fully completed, wrap up NOW: ' +
              'finish the most valuable part and clearly summarize what was done and what remains.'
            : 'Plan the remaining work to fit: batch independent tool calls into single rounds and avoid unnecessary steps.';
          messages.push({
            role: 'user',
            content: `[Step budget] ${remaining} of ${maxSteps} rounds remaining. ${guidance}`,
          });
        }

        // Squeeze old tool outputs before the model call so a long run
        // cannot blow up the context window (trace keeps the full text).
        compactToolResults(messages);

        const assistant = await this.callModel(model, body.provider, messages, [...this.toolDefinitions, ...frontendDefs], signal, turn, step);
        lastContent = assistant.content ?? '';
        messages.push({
          role: 'assistant',
          content: assistant.content ?? '',
          ...(assistant.reasoningContent ? { reasoning_content: assistant.reasoningContent } : {}),
          ...(assistant.toolCalls?.length ? { tool_calls: assistant.toolCalls } : {}),
        });

        // No tool calls → the turn is complete.
        if (!assistant.toolCalls || assistant.toolCalls.length === 0) {
          break;
        }

        // Ordered tool scheduling (harness tool-calls semantics, simplified:
        // sequential execution preserves model order and keeps v1 simple).
        for (const call of assistant.toolCalls) {
          if (signal.aborted) {
            doneReason = 'aborted';
            break;
          }
          const result = await this.executeCall(call, frontendByName, signal, turn, step, toolCtx);
          messages.push({
            role: 'tool',
            tool_call_id: call.id,
            content: result.content,
          });
          // siege can install/uninstall tools and download skills; refresh the
          // tool set and the system prompt immediately so subsequent tool_calls
          // in the same assistant turn can use them (mirrors the frontend loop).
          const calledName = call.function?.name ?? '';
          if (calledName === 'siege') {
            await this.refreshToolSet(body, messages);
          } else if (calledName && !frontendByName.has(calledName)) {
            markToolUsed(this.sessionId, calledName);
          }
        }
        if (signal.aborted) {
          doneReason = 'aborted';
          break;
        }
      }
      if (step >= maxSteps && doneReason === 'completed') {
        doneReason = 'max-steps';
        // Wrap-up call (harness-style graceful stop): one final tool-less
        // model call so the user gets a summary instead of a silent stop.
        // Not counted against maxSteps; a failure falls back to a
        // content-less max-steps ending.
        try {
          messages.push({
            role: 'user',
            content:
              `You have reached the step limit (${maxSteps}) for this task. ` +
              'Do not use any more tools. In 2-4 sentences, summarize what you completed and what remains.',
          });
          const summary = await this.callModel(model, body.provider, messages, [], signal, turn, step);
          lastContent = summary.content;
        } catch (e: any) {
          if (e?.name === 'AbortError' || signal.aborted) {
            doneReason = 'aborted';
          } else {
            // Wrap-up failure was previously silent — record it (not trace).
            recordErrorLog({
              email: this.userEmail ?? '',
              method: 'POST',
              path: '/api/agent-loop/run (max-steps summary)',
              statusCode: 500,
              error: e,
              requestBody: { sessionId: this.sessionId, runId: this.runId, model: body.model, provider: body.provider },
            }).catch(() => {});
            // Otherwise keep the content-less max-steps ending.
          }
        }
      }
    } catch (error: any) {
      if (error?.name === 'AbortError' || signal.aborted) {
        doneReason = 'aborted';
      } else {
        console.error('[agent-loop] fatal error', error);
        // emit('error') routes into error_logs (see emit) — no trace write.
        this.emit('error', {
          message: String(error?.message ?? error),
          fatal: true,
          model: body.model,
          provider: body.provider,
        }, turn, step);
        doneReason = 'aborted';
      }
    }

    this.emit('loop.done', {
      reason: doneReason,
      steps: step,
      content: lastContent,
      msgId: this.currentBubbleId ?? undefined,
      // The stop/max-steps notice the client will render gets its id here so
      // the persisted row and the client bubble converge on one _id.
      noticeMsgId: doneReason === 'completed' ? undefined : this.nextUiCardId(),
    }, turn, step);
    });
  }

  /** Recent memory-notes summary (prefetched once per run, appended to the prompt). */
  private memorySummarySection = '';

  /** Local skill catalog (prefetched per run; refreshed after siege skill ops). */
  private skillCatalog: { name: string; description: string }[] = [];

  /** Project-level skill catalog (`<projectRoot>/skills`), prefetched per run. */
  private projectSkillCatalog: { name: string; description: string }[] = [];

  /** Project root of the current run (null when none could be resolved). */
  private projectRoot: string | null = null;

  /** Total step budget of the current run (0 = unknown, omitted from the prompt). */
  private stepBudget = 0;

  /** Remaining count at which the last tail budget reminder was appended. */
  private lastBudgetWarnRemaining = 0;

  /** Project skills directory of the current run (null without a project). */
  private projectSkillsDir: string | null = null;

  /**
   * Assemble the system prompt: the client instruction (with the legacy
   * {{SKILLS_DIR}} template resolved) plus the project context (project root,
   * AGENTS.md, project-level skills), the server-side tool-registry state
   * (lazy loading rules, skill catalog) and the recent memory-notes summary —
   * all sourced from the ~/.Sally stores so they stay in sync with what the
   * siege tool operates on.
   */
  private async buildSystemPrompt(body: AgentRunBody): Promise<string> {
    let prompt = (body.instruction ?? '').split('{{SKILLS_DIR}}').join(SKILLS_DIR);
    // Inject the real execution environment (server) OS. The client passes
    // includeSystemInfo: false, so body.instruction carries no OS section.
    prompt += `\n\n${this.buildSystemInfoSection()}`;
    const projectSection = await this.buildProjectContextSection();
    if (projectSection) prompt += `\n\n${projectSection}`;
    const registrySection = this.buildRegistrySection();
    if (registrySection) prompt += `\n\n${registrySection}`;
    if (this.memorySummarySection) prompt += `\n\n${this.memorySummarySection}`;
    // Shared prompt modules (prompt-modules.ts): safety rules + output-format
    // conventions (LaTeX / Mermaid / ECharts / SVG), maintained server-side
    // and appended to EVERY run — main and forked sub-agents alike. The
    // client prompt bases no longer carry these sections; never re-add them
    // there (double injection).
    prompt += `\n\n${SAFETY_SECTION}`;
    prompt += `\n\n${OUTPUT_FORMAT_SECTION}`;
    // Sub-agent fork effort rules (design §6.5): fork is expensive (~15x
    // tokens); only parallelizable research/bulk work justifies it.
    if (this.toolDefinitions.some((d) => d.name === 'fork')) {
      prompt +=
        `\n\n## Sub-Agent Fork (fork tool)\n` +
        `You can fork yourself into sub-agents with the \`fork\` tool. Each sub-agent INHERITS this conversation's full context (system prompt + history, assembled server-side) and returns only a final summary; its tool set is restricted by the chosen agent preset (explore = read-only, worker = full tools minus fork). Sub-agents share this project directory — have them write large outputs to files and return file references plus a short summary.\n` +
        `Overview before dispatch: everything you output as a message BEFORE calling \`fork\` is inherited by every sub-agent — for multi-part deliverables (long documents, plans), write the outline/plan as a message first (confirm it with the user when the deliverable is large), then fork. State the division of labor (what each sub-agent covers, what NOT to duplicate) in the fork call's accompanying text or per-task fields, so each sub-agent knows where its task fits.\n` +
        `Effort scaling — fork sparingly:\n` +
        `- Do NOT fork simple, single-step, or quick lookup tasks: answer them directly (fork costs ~15x the tokens of doing it yourself — each sub-agent replays the full context).\n` +
        `- Do NOT fork subtasks that depend on each other's results: sub-agents run independently and CANNOT see each other's output — run dependent steps yourself, sequentially.\n` +
        `- Do NOT fork tasks that need the user's input or confirmation mid-way: sub-agents cannot interact with the user — keep user-facing decisions in this conversation.\n` +
        `- Fork when a task splits into 2-5 independent parallelizable subtasks (e.g. searching several unrelated areas, reviewing multiple files at depth, comparing distinct options).\n` +
        `- Prefer 2-3 sub-agents for research-type work; batch them in ONE fork call so they run in parallel.\n` +
        `- The result of a fork call is only the sub-agents' summaries — synthesize them into your own answer; do not re-verify their work with more tools unless something is inconsistent.`;
    }
    if (this.stepBudget > 0) {
      prompt +=
        `\n\n## Step Budget\n` +
        `You have at most ${this.stepBudget} tool-call rounds (steps) for this task. ` +
        'Be efficient: batch independent tool calls into a single round, avoid redundant reads, ' +
        'and plan so the task finishes within the budget. When few rounds remain you will get ' +
        'reminders in the conversation — treat them as a hard limit and wrap up in time.';
    }
    return prompt;
  }

  /** Server-side System Info section: all tools execute on this machine. */
  private buildSystemInfoSection(): string {
    const platformName =
      process.platform === 'darwin' ? 'macOS' :
      process.platform === 'win32' ? 'Windows' : 'Linux';
    return `## System Info:
Platform: ${platformName} (the server where all shell and file tools run)\n(When executing CLI commands, use OS-appropriate commands: e.g., 'open' on macOS, 'start' on Windows)`;
  }

  /**
   * Project-context section: the run's project root plus the shared project
   * memory file (AGENTS.md) content. Skill directories are listed by the
   * registry section instead, keeping memory and skills in separate sections.
   */
  private async buildProjectContextSection(): Promise<string> {
    if (!this.projectRoot) return '';
    const projectMemory = await readProjectMemory(this.projectRoot);
    const memoryFile = path.join(this.projectRoot, PROJECT_MEMORY_FILE);
    const lines = [
      '## Project Context',
      `Project root: ${this.projectRoot}`,
      `Project memory file: ${memoryFile}`,
      '',
      'Output convention: when mentioning a project file you created or edited in your reply, render it as a markdown link [file name](project-relative path), e.g. [report.md](outputs/report.md) — the user can click it to open the file preview. Embed images as ![alt](relative path). Never paste bare or absolute paths as plain text.',
    ];
    if (projectMemory) {
      lines.push('', projectMemory);
    } else {
      lines.push(
        '',
        `${PROJECT_MEMORY_FILE} does not exist yet. Create it with file_edit once you learn durable project facts (see PROJECT MEMORY & SKILL CAPTURE).`
      );
    }
    return lines.join('\n');
  }

  /** Registry-state section (installed/available tools + local skill catalog). */
  private buildRegistrySection(): string {
    const state = getDynamicState(this.sessionId);
    const catalog = listCatalog(this.toolPool);
    const desc = (name: string) => catalog.find((t) => t.name === name);
    const { installed, available } = resolveToolsForSession(this.toolPool, state);
    return buildRegistryInstruction({
      installed: installed.map((n) => desc(n) ?? { name: n, description: '' }),
      available: available.map((n) => desc(n) ?? { name: n, description: '' }),
      skillCatalog: this.skillCatalog,
      skillsDir: SKILLS_DIR,
      projectSkillCatalog: this.projectSkillCatalog,
      projectSkillsDir: this.projectSkillsDir,
    });
  }

  /**
   * Re-resolve the tool definitions and rewrite the system message after a
   * siege call changed the per-session lazy-tool state or the skills directory.
   */
  private async refreshToolSet(body: AgentRunBody, messages: LoopMessage[]): Promise<void> {
    try {
      this.skillCatalog = (await listDirSkills()).map((s) => ({ name: s.name, description: s.description }));
    } catch {
      /* keep the previous catalog */
    }
    if (this.projectSkillsDir) {
      try {
        this.projectSkillCatalog = (await listDirSkills(this.projectSkillsDir))
          .map((s) => ({ name: s.name, description: s.description }));
      } catch {
        /* keep the previous project catalog */
      }
    }
    const state = getDynamicState(this.sessionId);
    const { definitions } = resolveToolsForSession(this.toolPool, state);
    this.toolDefinitions = definitions;
    this.allowedToolNames = new Set(definitions.map((d) => d.name));
    if (body.instruction && messages.length > 0 && messages[0].role === 'system') {
      messages[0].content = await this.buildSystemPrompt(body);
    }
  }

  /** One streaming model call; emits reasoning.delta / message.delta / message.complete. */
  private async callModel(
    model: string,
    provider: string | undefined,
    messages: LoopMessage[],
    tools: unknown[],
    signal: AbortSignal,
    turn: number,
    step: number,
  ): Promise<{ content: string; reasoningContent?: string; toolCalls?: ToolCallBlock[] }> {
    const stream = streamLlm({
      provider,
      model,
      messages,
      tools,
      signal,
    });

    let content = '';
    let reasoningContent = '';
    const toolCalls: ToolCallBlock[] = [];
    let usage: any = undefined;
    const startedAt = Date.now();

    try {
      for await (const chunk of stream) {
        if (chunk.usage) usage = chunk.usage;
        const choice = chunk.choices?.[0];
        if (!choice) continue;
        const delta = choice.delta ?? {};
        if (delta.reasoning_content) {
          reasoningContent += delta.reasoning_content;
          this.emit('reasoning.delta', { delta: delta.reasoning_content }, turn, step);
        }
        if (delta.content) {
          content += delta.content;
          this.emit('message.delta', { delta: delta.content, msgId: this.ensureBubbleId(turn) }, turn, step);
        }
        if (delta.tool_calls) {
          mergeToolCalls(toolCalls, delta.tool_calls);
        }
      }
    } catch (error: any) {
      // Upstream stream failed (HTTP error, network drop): record an
      // error-status usage row so failed calls still show up in the stats,
      // same as the /chat_proxy streaming error branch.
      recordUsage({
        email: this.userEmail ?? '',
        provider: provider ?? '',
        model,
        agent: this.runKind === 'sub' ? 'sally-agent-loop:fork' : 'sally-agent-loop',
        latencyMs: Date.now() - startedAt,
        stream: true,
        status: 'error',
      });
      // Mirror the chat-proxy error branch: persist a status='error' row so
      // failed calls show up in the admin LLM-calls tab too. The request
      // snapshot preserves the messages array — for fork sub-runs this is the
      // buildForkMessages() snapshot the child actually sent.
      recordLlmCall({
        sessionId: this.sessionId,
        email: this.userEmail ?? '',
        source: 'chat',
        agent: this.runKind === 'sub' ? 'sally-agent-loop:fork' : 'sally-agent-loop',
        model,
        provider,
        request: { messages },
        response: String(error?.message ?? error),
        latencyMs: Date.now() - startedAt,
        stream: true,
        status: 'error',
      });
      // User-initiated cancel is not a server error — don't spam error logs.
      // The failure itself is recorded by the run's fatal-error handler via
      // emit('error') → error_logs (this error propagates up).
      throw error;
    }

    if (usage) {
      // Cache-hit normalization per the DeepSeek Harness adapter contract:
      // OpenAI-compatible wire exposes prompt_tokens_details.cached_tokens,
      // DeepSeek's OpenAI-wire API exposes prompt_cache_hit_tokens. Both are
      // a subset of prompt_tokens. Field stays undefined when the provider
      // does not report it (0 → undefined, so UI can tell "unsupported").
      const cacheRead = Number(
        usage.prompt_tokens_details?.cached_tokens
        ?? usage.prompt_cache_hit_tokens
        ?? 0
      );
      this.emit('usage', {
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        totalTokens: usage.total_tokens,
        ...(cacheRead > 0 ? { cacheReadTokens: cacheRead } : {}),
      }, turn, step);
    }

    // Persist the call's token usage (agent loop bypasses /chat_proxy, where
    // recordUsage used to live — without this, server-loop runs never show up
    // in the usage stats). Same attribution fields as the chat-proxy branch.
    recordUsage({
      email: this.userEmail ?? '',
      provider: provider ?? '',
      model,
      agent: this.runKind === 'sub' ? 'sally-agent-loop:fork' : 'sally-agent-loop',
      promptTokens: usage?.prompt_tokens,
      completionTokens: usage?.completion_tokens,
      totalTokens: usage?.total_tokens,
      latencyMs: Date.now() - startedAt,
      stream: true,
    });

    // Persist the raw call snapshot so the admin Sessions → LLM tab can show
    // exactly what the model received. The `messages` array below is the live
    // array sent to the provider — for fork sub-runs it is the buildForkMessages
    // snapshot (parent system + parent history + the fork task message), which
    // is the direct evidence that the child inherits the parent's context.
    recordLlmCall({
      sessionId: this.sessionId,
      email: this.userEmail ?? '',
      source: 'chat',
      agent: this.runKind === 'sub' ? 'sally-agent-loop:fork' : 'sally-agent-loop',
      model,
      provider,
      request: { messages },
      response: {
        role: 'assistant',
        content,
        ...(reasoningContent ? { reasoning_content: reasoningContent } : {}),
        ...(toolCalls.length ? { tool_calls: toolCalls } : {}),
      },
      promptTokens: usage?.prompt_tokens,
      completionTokens: usage?.completion_tokens,
      totalTokens: usage?.total_tokens,
      latencyMs: Date.now() - startedAt,
      stream: true,
    });

    this.emit('message.complete', {
      content,
      msgId: this.ensureBubbleId(turn),
      ...(reasoningContent ? { reasoningContent } : {}),
    }, turn, step);

    return {
      content,
      ...(reasoningContent ? { reasoningContent } : {}),
      ...(toolCalls.length ? { toolCalls } : {}),
    };
  }

  /**
   * Ask the user to approve one tool action. Emits approval.request, parks a
   * promise until POST /respond (kind='approval') settles it, and emits
   * approval.decision so the trace records the outcome. Timeout, abort, and
   * invalid answers all normalize to 'reject' — nothing runs unapproved.
   */
  private async requestApproval(
    callId: string,
    turn: number,
    step: number,
    userEmail: string | undefined,
    request: ApprovalToolRequest,
    signal: AbortSignal,
  ): Promise<ApprovalDecision> {
    if (isApprovalDisabled()) {
      this.emit('approval.decision', { callId, decision: 'reject' }, turn, step);
      return 'reject';
    }
    this.emit('approval.request', { callId, ...request }, turn, step);
    let timer: NodeJS.Timeout | undefined;
    try {
      const answer = await Promise.race([
        waitForFrontendResult(this.sessionId, this.runId, callId, signal),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('approval timeout')), APPROVAL_TIMEOUT_MS);
          timer.unref?.();
        }),
      ]);
      const decision = VALID_APPROVAL_DECISIONS.includes(answer as ApprovalDecision)
        ? (answer as ApprovalDecision)
        : 'reject';
      let persistFailed = false;
      if (decision === 'allow-always') {
        // 持久白名单：批量持久化全部可记忆前缀（经包装器/内联代码豁免
        // 筛选，且覆盖复合命令的每个非只读段——不再只存首段）。失败重试
        // 一次；仍失败则决策事件如实标记 persistFailed——用户点击产生的
        // 放行不能反悔（本次照常执行），但审计与事实不脱节：下次该命令
        // 照常弹卡（fail-safe），管理端可在 trace 中看到记忆缺口。
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            for (const prefix of rememberablePrefixes(request.command)) {
              await rememberAllowedCommand(userEmail, prefix);
            }
            persistFailed = false;
            break;
          } catch (err: any) {
            if (attempt === 1) {
              persistFailed = true;
              console.warn('[agent-loop] failed to persist allow rule:', err?.message ?? err);
            }
          }
        }
      }
      if (decision === 'allow-run') {
        // 会话级完全放行：本会话后续所有命令免审批（硬黑名单仍兜底）。
        // 服务端内存态，同会话跨轮次/run 生效，重启即清。
        rememberRunApproval(this.sessionId);
      }
      this.emit(
        'approval.decision',
        { callId, decision, ...(persistFailed ? { persistFailed: true } : {}) },
        turn,
        step,
      );
      return decision;
    } catch (error: any) {
      // Timeout or abort: clear the parked entry so it cannot settle later.
      if (error?.message === 'approval timeout') {
        settleFrontendRequest(this.sessionId, this.runId, callId, 'reject', false);
      }
      this.emit('approval.decision', { callId, decision: 'reject' }, turn, step);
      return 'reject';
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /** Execute one tool call: server tools in-process, frontend tools via round-trip. */
  private async executeCall(
    call: ToolCallBlock,
    frontendByName: Map<string, unknown>,
    signal: AbortSignal,
    turn: number,
    step: number,
    toolCtx?: RunToolContext,
  ): Promise<{ content: string; isError: boolean }> {
    const name = call.function?.name ?? '';
    const argsRaw = call.function?.arguments ?? '{}';
    const startedAt = Date.now();
    const isFrontend = frontendByName.has(name);

    // A tool call splits the assistant output: the pre-tool text bubble is
    // closed, the next text delta allocates a fresh bubble below the cards.
    this.closeBubble();
    this.emit('tool.call', {
      callId: call.id,
      name,
      arguments: argsRaw,
      mode: isFrontend ? 'frontend' : 'server',
      msgId: this.toolMsgId(call.id),
    }, turn, step);

    let result: { content: string; isError: boolean };
    // v2.4 fork cache alignment gate: forked children SEE the parent's full
    // tool definitions (byte-identical prompt-cache prefix) but may execute
    // only what their preset whitelist resolves to — the same protection
    // definition-filtering used to provide (no fork in children, read-only
    // presets, no client-side frontend tools without a client).
    if (this.inheritToolsMode && !this.allowedToolNames.has(name)) {
      result = {
        content:
          `Error: tool "${name}" is not available to this sub-agent ` +
          `(allowed: ${[...this.allowedToolNames].join(', ') || 'none'}). ` +
          'Continue the task with the allowed tools.',
        isError: true,
      };
    } else if (isFrontend) {
      result = await this.executeFrontendTool(call, argsRaw, signal);
    } else {
      const tool = getTool(name);
      if (!tool) {
        result = { content: `Error: unknown tool "${name}"`, isError: true };
      } else {
        try {
          const args = JSON.parse(argsRaw || '{}');
          const ui: ToolUi = {
            showCard: (card, data, title) => {
              this.emit('ui.card', { card, title, data, msgId: this.nextUiCardId() }, turn, step);
            },
          };
          // Per-call context: the approval gate is bound to this call's id so
          // the parked promise, SSE events, and trace rows all correlate.
          const ctx: RunToolContext | undefined = toolCtx
            ? {
                ...toolCtx,
                requestApproval: (request, approvalSignal) =>
                  this.requestApproval(call.id, turn, step, toolCtx.userEmail, request, approvalSignal),
                emitSandboxFact: (fact) => {
                  try {
                    this.emit('tool.sandbox', fact, turn, step);
                  } catch {
                    // Audit facts must never break tool execution.
                  }
                },
              }
            : undefined;
          const content = await tool.execute(args, signal, ui, ctx);
          result = { content, isError: false };
        } catch (error: any) {
          if (error?.name === 'AbortError') throw error;
          result = { content: `Error: ${String(error?.message ?? error)}`, isError: true };
        }
      }
    }

    // Tool execution failures also go to error_logs (not the trace) so the
    // admin console sees repeated tool breakdowns. Frontend tool errors come
    // back as a content string from the browser — record those too.
    if (result.isError) {
      recordErrorLog({
        email: this.userEmail ?? '',
        method: 'POST',
        path: '/api/agent-loop/run (tool)',
        statusCode: 500,
        error: new Error(`tool "${name}" failed: ${result.content.slice(0, 500)}`),
        requestBody: { callId: call.id, name, arguments: argsRaw, mode: isFrontend ? 'frontend' : 'server' },
      }).catch(() => {});
    }

    this.emit('tool.result', {
      callId: call.id,
      name,
      content: result.content.slice(0, 8000),
      isError: result.isError,
      durationMs: Date.now() - startedAt,
      msgId: this.toolMsgId(call.id),
    }, turn, step);
    return result;
  }

  /**
   * Hand a tool call to the browser and await POST /respond. The pending
   * promise is parked in the shared pending map; the route resolves it.
   */
  private async executeFrontendTool(
    call: ToolCallBlock,
    argsRaw: string,
    signal: AbortSignal,
  ): Promise<{ content: string; isError: boolean }> {
    let args: unknown;
    try {
      args = JSON.parse(argsRaw || '{}');
    } catch {
      args = argsRaw;
    }
    this.emit('frontend.tool.request', {
      callId: call.id,
      name: call.function?.name ?? '',
      arguments: args,
    });
    try {
      const content = await waitForFrontendResult(this.sessionId, this.runId, call.id, signal);
      return { content, isError: false };
    } catch (error: any) {
      if (error?.name === 'AbortError' || signal.aborted) throw error;
      return { content: `Error: frontend tool failed: ${String(error?.message ?? error)}`, isError: true };
    }
  }
}

/** Merge one streaming tool_calls delta chunk into accumulated blocks. */
function mergeToolCalls(acc: ToolCallBlock[], deltas: any[]): void {
  for (const delta of deltas) {
    const index = typeof delta.index === 'number' ? delta.index : acc.length;
    if (!acc[index]) {
      acc[index] = {
        id: delta.id ?? '',
        type: 'function',
        function: { name: '', arguments: '' },
      };
    }
    if (delta.id) acc[index].id = delta.id;
    if (delta.function?.name) acc[index].function.name += delta.function.name;
    if (delta.function?.arguments) acc[index].function.arguments += delta.function.arguments;
  }
}

