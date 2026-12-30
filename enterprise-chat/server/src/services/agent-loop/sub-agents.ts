/**
 * Built-in sub-agent presets for the fork tool (design:
 * docs/agent-loop-sub-agent-fork-design.md §5.2/§5.3).
 *
 * v1 hardcodes `explore` (read-only) and `worker` (full server tools minus
 * fork); the v2 `agent_definitions` DB table replaces this registry.
 * @module services/agent-loop/sub-agents
 */

import { SUB_MAX_STEPS, type ForkJob, type LoopMessage, type SubAgentDefinition, type ToolDefinition } from './types';

export const SUB_AGENTS: Record<string, SubAgentDefinition> = {
  explore: {
    name: 'explore',
    description:
      'Read-only researcher: searches, reads and summarizes files and docs. Cannot write, edit or run state-changing commands.',
    tools: ['file_read', 'file_map'],
    readOnly: true,
    maxSteps: SUB_MAX_STEPS,
    systemPrompt:
      'You are a focused research sub-agent. You ONLY investigate and summarize — you never modify anything. ' +
      'Read the referenced files, follow the objective, and return a dense, self-contained summary: key findings, ' +
      'exact file references for every claim, and open questions. Do not speculate beyond what you read.',
  },
  worker: {
    name: 'worker',
    description:
      'General-purpose worker: can read/write project files and run commands. Use for forked implementation or bulk subtasks.',
    tools: [
      'file_read', 'file_map', 'file_edit', 'shell', 'create_images',
      'pdf_list_comments', 'pdf_add_comments', 'pdf_remove_comment',
      'markdown_to_word', 'pdf_to_image', 'analyze_image', 'mcp:*',
    ],
    maxSteps: SUB_MAX_STEPS,
    systemPrompt:
      'You are a task-execution sub-agent. Complete the forked task precisely and report back. ' +
      'Write large outputs to files under the project root and return only file references plus a concise summary of what you did. ' +
      'Stay inside the task boundary: do not start related-but-unrequested work.',
  },
};

export function getSubAgent(name: string): SubAgentDefinition | undefined {
  return SUB_AGENTS[name];
}

/**
 * Compose the child run's task message (design §5.3 v2.2): under fork semantics
 * the child INHERITS the parent's full context (buildForkMessages snapshot is
 * prepended by buildChildRunBody), so this message only needs to state the
 * fork role, the task (objective / output format / tool guidance / boundary)
 * and the summary-only reply contract.
 */
export function buildChildTaskPrompt(
  task: string,
  context?: string,
  agentName?: string,
): string {
  const lines = [
    `You are a forked copy of the parent agent${agentName ? ` (${agentName} preset: you see the parent's full tool list, but can only execute the preset's tools)` : ''}, working inside the same project directory. Your context above is the parent's full conversation history — use it; do not redo work it already shows as done.`,
    'Any "[Step budget]" messages in that history belong to the parent run (kept verbatim for cache alignment) — ignore them for your own step budget.',
    'Execute ONLY the task below and reply with your final summary — this reply is the ONLY thing the parent agent will see.',
    '',
    '## Task',
    task,
  ];
  if (context) {
    lines.push('', '## Parent-provided context', context);
  }
  return lines.join('\n');
}

/** AgentRunBody for one forked child run (local placement or queue worker). */
export function buildChildRunBody(args: {
  childSessionId: string;
  childRunId: string;
  parentSessionId: string;
  parentRunId: string;
  depth: number;
  agentName: string;
  task: string;
  context?: string;
  /**
   * Fork-context snapshot (§5.3 v2.2, buildForkMessages output): system
   * message + parent history. Prepended verbatim; the task message is
   * appended after it. When absent/empty, fall back to the preset
   * systemPrompt so the child still gets a system message.
   */
  forkMessages?: LoopMessage[];
  /**
   * v2.4 fork cache alignment: the parent's model-visible tool definitions,
   * replayed verbatim as the child's visible set (AgentRunBody.inheritTools).
   * Execution is still gated to the preset whitelist by the child loop.
   */
  inheritTools?: ToolDefinition[];
  model?: string;
  provider?: string;
  projectRoot?: string;
  projectId?: number;
  userEmail?: string;
  permissionMode?: import('./permissions').ClientPermissionMode;
}): {
  sessionId: string;
  runId: string;
  parentSessionId: string;
  parentRunId: string;
  depth: number;
  runKind: 'sub';
  subAgent: string;
  messages: LoopMessage[];
  instruction?: string;
  tools: string[];
  inheritTools?: ToolDefinition[];
  model?: string;
  provider?: string;
  projectRoot?: string;
  projectId?: number;
  userEmail?: string;
  permissionMode?: import('./permissions').ClientPermissionMode;
  maxSteps: number;
  frontendTools: [];
  subTask: string;
} {
  const def = getSubAgent(args.agentName) ?? SUB_AGENTS.worker;
  const forkContext = args.forkMessages && args.forkMessages.length ? args.forkMessages : undefined;
  return {
    sessionId: args.childSessionId,
    runId: args.childRunId,
    parentSessionId: args.parentSessionId,
    parentRunId: args.parentRunId,
    depth: args.depth,
    runKind: 'sub',
    subAgent: args.agentName,
    subTask: args.task,
    messages: [
      ...(forkContext ?? []),
      {
        role: 'user',
        content: buildChildTaskPrompt(args.task, args.context, args.agentName),
      },
    ],
    // fork 模式不设 instruction：历史首位已带父 system 消息（再设会双 system）。
    // 无 fork 快照时回落预设 systemPrompt，保证子 run 仍有 system 消息。
    ...(forkContext ? {} : { instruction: def.systemPrompt }),
    tools: def.tools,
    ...(args.inheritTools?.length ? { inheritTools: args.inheritTools } : {}),
    ...(args.model ? { model: args.model } : {}),
    ...(args.provider ? { provider: args.provider } : {}),
    ...(args.projectRoot ? { projectRoot: args.projectRoot } : {}),
    ...(args.projectId != null ? { projectId: args.projectId } : {}),
    ...(args.userEmail ? { userEmail: args.userEmail } : {}),
    ...(args.permissionMode ? { permissionMode: args.permissionMode } : {}),
    maxSteps: def.maxSteps ?? SUB_MAX_STEPS,
    frontendTools: [],
  };
}

/** Map a queued ForkJob onto the child run body (queue-worker side). */
export function childBodyFromJob(job: ForkJob) {
  return buildChildRunBody({
    childSessionId: job.childSessionId,
    childRunId: job.childRunId,
    parentSessionId: job.parentSessionId,
    parentRunId: job.parentRunId,
    depth: job.depth,
    agentName: job.agent,
    task: job.task,
    ...(job.context ? { context: job.context } : {}),
    ...(job.messages?.length ? { forkMessages: job.messages } : {}),
    ...(job.inheritTools?.length ? { inheritTools: job.inheritTools } : {}),
    ...(job.model ? { model: job.model } : {}),
    ...(job.provider ? { provider: job.provider } : {}),
    ...(job.projectRoot ? { projectRoot: job.projectRoot } : {}),
    ...(job.projectId != null ? { projectId: job.projectId } : {}),
    ...(job.userEmail ? { userEmail: job.userEmail } : {}),
    ...(job.permissionMode ? { permissionMode: job.permissionMode } : {}),
  });
}
