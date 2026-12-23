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
  permissionMode?: 'read-only' | 'workspace-write' | 'full-access';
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
   * Desk hybrid LLM routing for tools that make their own model calls
   * (e.g. analyze_image). Mirrors AgentRunBody so a tool's streamLlm call
   * takes the same transport path as the main loop; without it a remote-only
   * provider/model falls back to the local provider store and fails.
   */
  modelSourceId?: string;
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
}

export interface RunStartPayload {
  model: string;
  tools: string[];
  maxSteps: number;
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
  prefixes?: string[];
  browserAction?: string;
  browserUrl?: string;
  /** When true, the card asks the user to type in the page; the tool does not run. */
  browserSensitive?: boolean;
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
   * 'read-only' | 'workspace-write' (default) | 'full-access'. Passed to
   * tools via RunToolContext; the shell approval gate branches on it.
   */
  permissionMode?: 'read-only' | 'workspace-write' | 'full-access';
  /**
   * Authenticated user's email, injected by routes/agent-loop from the auth
   * plugin. Not client input. Passed to server tools (e.g. builtin MCP
   * services) so they can resolve per-user configuration.
   */
  userEmail?: string;
  /** Model source the LLM calls go to ('local' | 'sally' | 'ent:<id>'; resolved server-side). */
  modelSourceId?: string;
  /**
   * The exact IChatMessage the client appended for this turn's user input
   * (with its `_id`, context, mentions, contextItems). Persisted verbatim by
   * the background session persister so the DB matches what the client shows.
   * Optional for backward compatibility with older clients.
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

/** Built-in default; AGENT_LOOP_MAX_STEPS overrides it (desktop escape hatch —
 * the client is trusted and there is no admin console to configure this). */
export const DEFAULT_MAX_STEPS = (() => {
  const raw = Number(process.env.AGENT_LOOP_MAX_STEPS);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 50;
})();
