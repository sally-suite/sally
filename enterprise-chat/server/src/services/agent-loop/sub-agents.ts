/**
 * Built-in sub-agent presets for the delegate tool (design:
 * docs/agent-loop-sub-agent-delegate-design.md §5.2/§5.3).
 *
 * v1 hardcodes `explore` (read-only) and `worker` (full server tools minus
 * delegate); the v2 `agent_definitions` DB table replaces this registry.
 * @module services/agent-loop/sub-agents
 */

import { SUB_MAX_STEPS, type DelegateJob, type SubAgentDefinition } from './types';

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
      'General-purpose worker: can read/write project files and run commands. Use for delegated implementation or bulk subtasks.',
    tools: [
      'file_read', 'file_map', 'file_edit', 'shell', 'create_images',
      'pdf_list_comments', 'pdf_add_comment', 'pdf_remove_comment',
      'markdown_to_word', 'pdf_to_image', 'analyze_image', 'mcp:*',
    ],
    maxSteps: SUB_MAX_STEPS,
    systemPrompt:
      'You are a task-execution sub-agent. Complete the delegated task precisely and report back. ' +
      'Write large outputs to files under the project root and return only file references plus a concise summary of what you did. ' +
      'Stay inside the task boundary: do not start related-but-unrequested work.',
  },
};

export function getSubAgent(name: string): SubAgentDefinition | undefined {
  return SUB_AGENTS[name];
}

/**
 * Compose the child run's single user message (design §5.3: fresh context —
 * no parent assistant/tool messages and no parent system prompt. A capped
 * block of the parent's recent USER messages is injected so the user's own
 * constraints survive even when the model omits `context`; the task prompt
 * must still be self-contained: objective / output format / tool guidance /
 * boundary).
 */
export function buildChildTaskPrompt(
  task: string,
  context?: string,
  agentName?: string,
  parentConversation?: string,
): string {
  const lines = [
    `You are a delegated sub-agent${agentName ? ` (${agentName})` : ''} working inside the parent agent's project directory.`,
    'Complete the following task and reply with your final summary — this reply is the ONLY thing the parent agent will see.',
    '',
    '## Task',
    task,
  ];
  if (parentConversation) {
    lines.push(
      '',
      '## Parent conversation (recent user messages)',
      'The user said the following to the parent agent — honor these constraints within your task boundary:',
      parentConversation,
    );
  }
  if (context) {
    lines.push('', '## Parent-provided context', context);
  }
  return lines.join('\n');
}

/** AgentRunBody for one delegated child run (local placement or queue worker). */
export function buildChildRunBody(args: {
  childSessionId: string;
  childRunId: string;
  parentSessionId: string;
  parentRunId: string;
  depth: number;
  agentName: string;
  task: string;
  context?: string;
  parentConversation?: string;
  model?: string;
  provider?: string;
  projectRoot?: string;
  projectId?: number;
  userEmail?: string;
  permissionMode?: 'read-only' | 'workspace-write' | 'full-access';
}): {
  sessionId: string;
  runId: string;
  parentSessionId: string;
  parentRunId: string;
  depth: number;
  runKind: 'sub';
  subAgent: string;
  messages: { role: 'user'; content: string }[];
  instruction: string;
  tools: string[];
  model?: string;
  provider?: string;
  projectRoot?: string;
  projectId?: number;
  userEmail?: string;
  permissionMode?: 'read-only' | 'workspace-write' | 'full-access';
  maxSteps: number;
  frontendTools: [];
  subTask: string;
} {
  const def = getSubAgent(args.agentName) ?? SUB_AGENTS.worker;
  return {
    sessionId: args.childSessionId,
    runId: args.childRunId,
    parentSessionId: args.parentSessionId,
    parentRunId: args.parentRunId,
    depth: args.depth,
    runKind: 'sub',
    subAgent: args.agentName,
    subTask: args.task,
    messages: [{
      role: 'user',
      content: buildChildTaskPrompt(args.task, args.context, args.agentName, args.parentConversation),
    }],
    instruction: def.systemPrompt,
    tools: def.tools,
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

/** Map a queued DelegateJob onto the child run body (queue-worker side). */
export function childBodyFromJob(job: DelegateJob) {
  return buildChildRunBody({
    childSessionId: job.childSessionId,
    childRunId: job.childRunId,
    parentSessionId: job.parentSessionId,
    parentRunId: job.parentRunId,
    depth: job.depth,
    agentName: job.agent,
    task: job.task,
    ...(job.context ? { context: job.context } : {}),
    ...(job.parentConversation ? { parentConversation: job.parentConversation } : {}),
    ...(job.model ? { model: job.model } : {}),
    ...(job.provider ? { provider: job.provider } : {}),
    ...(job.projectRoot ? { projectRoot: job.projectRoot } : {}),
    ...(job.projectId != null ? { projectId: job.projectId } : {}),
    ...(job.userEmail ? { userEmail: job.userEmail } : {}),
    ...(job.permissionMode ? { permissionMode: job.permissionMode } : {}),
  });
}
