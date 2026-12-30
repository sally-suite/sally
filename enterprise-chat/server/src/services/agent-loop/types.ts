/**
 * Server-side agent loop (ported from DeepSeek Harness agent-loop architecture,
 * de-Cordis-ized). This module defines our own wire protocol so the frontend and
 * the loop implementation stay decoupled: the loop is a replaceable service.
 * @module services/agent-loop/types
 */

/** Discriminator for every event on the wire and in the JSONL trace. */
export type AgentEventType =
  | 'run.start'
  | 'turn.start'
  | 'step.start'
  | 'reasoning.delta'
  | 'message.delta'
  | 'message.complete'
  | 'tool.call'
  | 'tool.result'
  | 'tool.sandbox'
  | 'approval.request'
  | 'approval.decision'
  | 'frontend.tool.request'
  | 'ui.card'
  | 'loop.done'
  | 'error'
  | 'usage';

/** Tool-call block in OpenAI function-calling format. */
export interface ToolCallBlock {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

/** OpenAI-compatible chat message used by the loop context. */
export interface LoopMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content?: string | null;
  reasoning_content?: string | null;
  tool_calls?: ToolCallBlock[];
  tool_call_id?: string;
}

/** Tool definition exposed to the model (OpenAI function schema). */
export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

/** Per-run user context handed to server tools (builtin MCP services etc.). */
export interface RunToolContext {
  /** Authenticated user's email (injected server-side; never client input). */
  userEmail?: string;
  /** Current project id, when the run is scoped to a project. */
  projectId?: number;
  /** Session id the run belongs to (used by siege for per-session state). */
  sessionId?: string;
  /** Tool name pool declared by the client for this run (siege install pool). */
  toolPool?: string[];
  /** Permission preset chosen for this run (see AgentRunBody.permissionMode). */
  permissionMode?: import('./permissions').ClientPermissionMode;
  /**
   * Ask the user to approve a sensitive action before the tool performs it
   * (shell commands that are not provably read-only). Resolves with the
   * user's decision; 'reject' means the action must not be performed and the
   * tool returns a normalized error instead of executing.
   */
  requestApproval?: (
    request: import('./permissions').ApprovalToolRequest,
    signal: AbortSignal
  ) => Promise<import('./permissions').ApprovalDecision>;
  /**
   * Record one sandbox-enforcement fact into the audit trace ('tool.sandbox'
   * event): which kernel backend wrapped the command ('landlock' | 'seatbelt'
   * | 'windows-acl' | 'none') and, on rejection, that the sandbox denied it.
   * Log-only: trace + SSE subscriber, never shown to the model. Fire-safe —
   * implementations must not throw into the tool.
   */
  emitSandboxFact?: (fact: { tool: string; backend: string; denied?: boolean }) => void;
  /**
   * Sub-agent fork coordination handle (design §6.1), provided by the parent
   * loop to the `fork` tool: bridge a child-run event into the parent's event
   * stream (parent seq stamping — the fork tool tags childSessionId etc.).
   */
  fork?: {
    /** Parent run id (children carry it for cascade-cancel / attribution). */
    parentRunId: string;
    /** Parent session id (synthetic child sessionId derives from it). */
    parentSessionId: string;
    /** Parent run nesting depth (children get depth + 1). */
    depth: number;
    /** Model the child body inherits. */
    model?: string;
    /** Provider the child body inherits. */
    provider?: string;
    /** Project root for the child's sandbox (shared with the parent run). */
    projectRoot?: string;
    /**
     * LIVE reference to the parent run's message array (system + history).
     * The fork tool snapshots it at execute time via buildForkMessages —
     * one snapshot per fork call, shared by all tasks in that call.
     */
    forkMessages?: LoopMessage[];
    /**
     * LIVE view of the parent run's model-visible tool definitions (server
     * defs + frontend defs), read at fork-execute time so mid-run siege
     * changes are reflected. v2.4: the child body replays this array verbatim
     * (AgentRunBody.inheritTools) so the child's first request serializes
     * byte-identically to the parent's last call — prompt-cache prefix match.
     * Execution stays whitelist-gated (sub-agent preset tools).
     */
    getTools?: () => ToolDefinition[];
    /** Bridge one child event into the parent run's event stream. */
    adoptChildEvent: (event: AgentEvent) => void;
  };
}

/** How a tool is executed. `server` runs in-process; `frontend` round-trips to the browser. */
export type ToolExecutionMode = 'server' | 'frontend';

/**
 * The single event envelope. Every event carries a monotonic `seq` per session
 * so the frontend can resume and the trace can be replayed in order.
 */
export interface AgentEvent<P = unknown> {
  seq: number;
  sessionId: string;
  runId: string;
  ts: string;
  type: AgentEventType;
  turn?: number;
  step?: number;
  payload: P;
  /**
   * Sub-agent fork: present only on events BRIDGED from a child run into the
   * parent's stream (see tools/fork.ts). `seq` is the parent stream's seq;
   * `sessionId` is the parent's; `runId` is the CHILD run's. Clients use
   * `childSessionId` to fold these events into the fork tool card.
   */
  childSessionId?: string;
  /** Parent run id (set on both child-run and bridged events). */
  parentRunId?: string;
  /** Sub-agent nesting depth (0 = main run, 1 = forked child). */
  depth?: number;
}

export interface RunStartPayload {
  model: string;
  tools: string[];
  maxSteps: number;
  /** Whether this run is a forked sub-agent run ('main' when omitted). */
  runKind?: 'main' | 'sub';
}

export interface MessageDeltaPayload {
  delta: string;
  /** Stable chat-message id of the bubble this delta belongs to (persisted). */
  msgId?: string;
}

export interface ReasoningDeltaPayload {
  delta: string;
}

export interface MessageCompletePayload {
  content: string;
  reasoningContent?: string;
  /** Stable chat-message id of this assistant bubble (persisted). */
  msgId?: string;
}

export interface ToolCallPayload {
  callId: string;
  name: string;
  arguments: string;
  mode: ToolExecutionMode;
  /** Stable chat-message id of the tool card (persisted). */
  msgId?: string;
}

export interface ToolResultPayload {
  callId: string;
  name: string;
  content: string;
  isError: boolean;
  durationMs: number;
  /** Stable chat-message id of the tool card (persisted). */
  msgId?: string;
}

export interface FrontendToolRequestPayload {
  callId: string;
  name: string;
  arguments: unknown;
}

/**
 * A tool asks the user to approve a sensitive action (currently: shell
 * commands that are not provably read-only). The decision round-trips through
 * POST /respond with kind='approval' and settles the parked approval promise.
 */
export interface ApprovalRequestPayload {
  callId: string;
  tool: string;
  command: string;
  cwd: string;
  reason: string;
  risk: string;
}

/** The user's (or a timeout's) decision on one approval request. */
export interface ApprovalDecisionPayload {
  callId: string;
  decision: 'allow-once' | 'allow-always' | 'allow-run' | 'reject';
}

export interface LoopDonePayload {
  reason: 'completed' | 'max-steps' | 'aborted';
  steps: number;
  content: string;
  /** Id of the final assistant bubble, when one is open (persisted). */
  msgId?: string;
  /**
   * Stable id for the stop/max-steps notice bubble the client renders (and
   * the background persister stores) so both sides converge on one row.
   */
  noticeMsgId?: string;
}

export interface ErrorPayload {
  message: string;
  fatal: boolean;
}

export interface UsagePayload {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

/**
 * UI card pushed by a server-side tool (extensible: any tool may render a
 * chat card in the browser). `card` is a registry key resolved to a React
 * component on the client; `data` is the serialized card input.
 */
export interface UICardPayload {
  card: string;
  title?: string;
  data: unknown;
  /** Stable chat-message id of the card notice (persisted). */
  msgId?: string;
}

/** A server-side tool implementation. */
export interface ServerTool {
  definition: ToolDefinition;
  mode: ToolExecutionMode;
  execute: (
    args: Record<string, unknown>,
    signal: AbortSignal,
    ui?: ToolUi,
    ctx?: RunToolContext
  ) => Promise<string>;
}

/** UI hooks a server tool may use to render chat cards in the browser. */
export interface ToolUi {
  showCard: (card: string, data: unknown, title?: string) => void;
}

/** Body of POST /api/agent-loop/run. */
export interface AgentRunBody {
  sessionId: string;
  /** System instruction (plugin instruction + data context). */
  instruction?: string;
  /** Conversation history in order, without the system message. */
  messages: LoopMessage[];
  /** Names of registered server tools to expose, plus any frontend tools. */
  tools?: string[];
  /** Tools executed in the browser (declared by the client each run). */
  frontendTools?: ToolDefinition[];
  /**
   * v2.4 fork cache alignment: verbatim copy of the parent run's model-visible
   * tool definitions, used by the child loop AS the visible set so its first
   * request serializes byte-identically to the parent's last call (prompt-cache
   * prefix match). Present only on forked child runs; execution of non-preset
   * tools is still rejected by the loop's whitelist gate.
   */
  inheritTools?: ToolDefinition[];
  /** Provider id, matching /chat_proxy semantics ("sally" = online proxy). */
  provider?: string;
  model?: string;
  temperature?: number;
  maxSteps?: number;
  /**
   * Project id (frontend `currentProject.id`). Resolved server-side against
   * the authenticated user's email to an absolute root; file tools then
   * allow paths under both ~/.Sally and that project directory.
   */
  projectId?: number;
  /** Server-resolved project root (routes/agent-loop from projectId + user email). Not client input. */
  projectRoot?: string;
  /**
   * Permission preset for this run (Harness permission-presets port):
   * 'manual' | 'auto' (default) | 'full-access'. Passed to tools via
   * RunToolContext; the shell approval gate branches on it.
   */
  permissionMode?: import('./permissions').ClientPermissionMode;
  /**
   * Authenticated user's email, injected by routes/agent-loop from the auth
   * plugin. Not client input. Passed to server tools (e.g. builtin MCP
   * services) so they can resolve per-user configuration.
   */
  userEmail?: string;
  /**
   * The client-assigned chat message for this turn (persisted by the
   * background SessionPersister before the first model call). Not required for
   * clients that only stream.
   */
  userMessage?: any;
  /**
   * Serialized chat-tree snapshot (frontend `serializeTree` output) taken at
   * run start, plus the turn node id (== the user message `_id`) this run
   * belongs to. The background persister appends the run's produced message
   * ids to that turn and saves the tree, so fork branches survive a run whose
   * client detached. Optional: absent → the server never touches the tree.
   */
  treeSnapshot?: any;
  treeTurnId?: string | null;
  /**
   * Sub-agent fork (design: docs/agent-loop-sub-agent-fork-design.md). The
   * run kind gates manager/persister/usage behavior: 'sub' runs are forked
   * child runs on synthetic session ids (`${parentSessionId}#sub-<runId8>`)
   * that behave as ordinary runs everywhere else.
   */
  runKind?: 'main' | 'sub';
  /** For 'sub' runs: the parent session the child session hangs under. */
  parentSessionId?: string;
  /** For 'sub' runs: the parent run id (usage attribution, cascade cancel). */
  parentRunId?: string;
  /** Sub-agent nesting depth (0 = main run). */
  depth?: number;
  /**
   * Pre-allocated run id. The fork tool allocates the child run id BEFORE
   * starting the child so the synthetic sessionId formula (which embeds the
   * run id prefix) is deterministic. Ignored for normal client runs.
   */
  runId?: string;
  /** For 'sub' runs: the sub-agent preset name (explore/worker). */
  subAgent?: string;
  /**
   * For 'sub' runs: the raw task string (NOT the rendered child prompt).
   * Stored to agent_sub_runs.task so the sidebar tree shows the bare task
   * the parent agent forked (matching the fork card), instead of the
   * full "You are a forked sub-agent…" prompt wrapper.
   */
  subTask?: string;
}

/** Body of POST /api/agent-loop/respond (answer to a frontend tool request). */
export interface AgentRespondBody {
  sessionId: string;
  runId: string;
  callId: string;
  content: string;
  isError?: boolean;
  /**
   * 'approval' settles a parked approval request: content is the decision
   * string ('allow-once' | 'allow-always' | 'allow-run' | 'reject'). Default 'tool-result'.
   */
  kind?: 'tool-result' | 'approval';
}

export const DEFAULT_MAX_STEPS = 50;

// ── Sub-agent fork (design §6.5 容量与成本闸) ──────────────────────────────

/** Max tasks in one fork call (tool schema maxItems). */
export const FORK_MAX_TASKS = 5;
/** Sub-agent nesting depth cap (v1: depth = 1, no grand-children). */
export const FORK_MAX_DEPTH = Number(process.env.AGENT_LOOP_FORK_MAX_DEPTH ?? 1) || 1;
/** Step budget for a forked child run. */
export const SUB_MAX_STEPS = Number(process.env.AGENT_LOOP_SUB_MAX_STEPS ?? 20) || 20;
/** How long the parent's synchronous join may wait before cancelling children. */
export const FORK_JOIN_TIMEOUT_MS = Number(process.env.AGENT_LOOP_FORK_JOIN_TIMEOUT_MS ?? 15 * 60_000) || 15 * 60_000;
/** Local fork slots per instance before jobs go to the Redis queue. */
export const FORK_SLOTS = Number(process.env.AGENT_LOOP_FORK_SLOTS ?? 4) || 4;
/** Fork-context snapshot (§5.3 v2.2): max non-system messages copied to a child. */
export const FORK_CONTEXT_MAX_MESSAGES = Number(process.env.AGENT_LOOP_FORK_CONTEXT_MAX_MESSAGES ?? 200) || 200;
/** Fork-context snapshot: total content-char cap (oldest non-system messages dropped first). */
export const FORK_CONTEXT_MAX_TOTAL_CHARS = Number(process.env.AGENT_LOOP_FORK_CONTEXT_MAX_TOTAL_CHARS ?? 120_000) || 120_000;
/** Fork placement: auto (local-first then queue) | local only | sticky (queue on parent instance). */
export type ForkPlacement = 'auto' | 'local' | 'sticky';
export function getForkPlacement(): ForkPlacement {
  const v = process.env.AGENT_LOOP_FORK_PLACEMENT;
  return v === 'local' || v === 'sticky' ? v : 'auto';
}

/** One task of a fork tool call (§5.1). */
export interface ForkTask {
  agent: string;
  task: string;
  context?: string;
}

/** The job enqueued onto the Redis fork queue (§4.3). */
export interface ForkJob {
  childSessionId: string;
  childRunId: string;
  parentSessionId: string;
  parentRunId: string;
  parentInstanceId: string;
  agent: string;
  task: string;
  context?: string;
  /**
   * Fork-context snapshot (§5.3 v2.2): the parent's messages copy (system +
   * history, buildForkMessages output). The queue worker passes it through to
   * buildChildRunBody verbatim — the child's messages = snapshot + task message.
   */
  messages?: LoopMessage[];
  /**
   * v2.4 fork cache alignment: the parent's model-visible tool definitions
   * (plain JSON, serializable). The queue worker forwards it to
   * buildChildRunBody so remote children match the parent's cached prefix too.
   */
  inheritTools?: ToolDefinition[];
  depth: number;
  model?: string;
  provider?: string;
  projectRoot?: string;
  projectId?: number;
  userEmail?: string;
  permissionMode?: import('./permissions').ClientPermissionMode;
  maxSteps: number;
  enqueuedAt: string;
}

/**
 * A built-in sub-agent preset (§5.2). v1 hardcodes explore/worker; the v2
 * `agent_definitions` table replaces this registry.
 */
export interface SubAgentDefinition {
  name: string;
  description: string;
  /** Tool name pool exposed to the child run. */
  tools: string[];
  /** Read-only gate: only tools that cannot mutate the workspace. */
  readOnly?: boolean;
  systemPrompt: string;
  maxSteps?: number;
}
