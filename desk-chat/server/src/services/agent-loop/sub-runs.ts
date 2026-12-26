/**
 * Bookkeeping for delegated sub-agent runs (design:
 * docs/agent-loop-sub-agent-delegate-design.md §6.2 `agent_sub_runs`).
 *
 * One row per delegated child run, written by the instance that OWNS the child
 * run. Serves:
 * - the conversation tree's status badges (running/completed/failed),
 * - audit (what was delegated, by which parent run, outcome),
 * - orphan判定 (rows stuck in 'running' after a crash).
 * @module services/agent-loop/sub-runs
 */

import AgentSubRun from '../../models/agent_sub_runs';

export interface SubRunRecord {
  childSessionId: string;
  email: string;
  parentSessionId: string;
  parentRunId: string;
  childRunId: string;
  agent: string;
  task: string;
}

/** Register a delegated child run as soon as it starts (status='running'). */
export async function createSubRun(rec: SubRunRecord): Promise<void> {
  try {
    await AgentSubRun.upsert({
      childSessionId: rec.childSessionId,
      email: rec.email,
      parentSessionId: rec.parentSessionId,
      parentRunId: rec.parentRunId,
      childRunId: rec.childRunId,
      agent: rec.agent,
      task: rec.task,
      status: 'running',
      startedAt: new Date(),
    });
  } catch (err: any) {
    console.warn('[agent-loop:sub-runs] create failed:', err?.message ?? err);
  }
}

export interface SubRunOutcome {
  status: 'completed' | 'partial' | 'error' | 'cancelled';
  summary?: string;
  usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number };
}

/** Settle a child run row with its final status, summary and usage totals. */
export async function finishSubRun(childSessionId: string, outcome: SubRunOutcome): Promise<void> {
  try {
    const [updates] = await AgentSubRun.update(
      {
        status: outcome.status,
        summary: outcome.summary ?? null,
        ...(outcome.usage?.promptTokens != null ? { promptTokens: outcome.usage.promptTokens } : {}),
        ...(outcome.usage?.completionTokens != null ? { completionTokens: outcome.usage.completionTokens } : {}),
        ...(outcome.usage?.totalTokens != null ? { totalTokens: outcome.usage.totalTokens } : {}),
        endedAt: new Date(),
      },
      { where: { childSessionId } },
    );
    return void updates;
  } catch (err: any) {
    console.warn('[agent-loop:sub-runs] finish failed:', err?.message ?? err);
  }
}

/** List the child runs of one parent session (conversation tree data source). */
export async function listSubRuns(parentSessionId: string, email: string) {
  try {
    // 本地 desk 无登录态时 email 为空串——只按父会话过滤即可
    const rows = await AgentSubRun.findAll({
      where: email ? { parentSessionId, email } : { parentSessionId },
      order: [['created_at', 'ASC']],
    });
    return rows.map((r) => ({
      childSessionId: r.getDataValue('childSessionId'),
      parentRunId: r.getDataValue('parentRunId'),
      agent: r.getDataValue('agent'),
      task: r.getDataValue('task'),
      status: r.getDataValue('status'),
      summary: r.getDataValue('summary') ?? undefined,
      startedAt: r.getDataValue('startedAt'),
      endedAt: r.getDataValue('endedAt'),
    }));
  } catch (err: any) {
    console.warn('[agent-loop:sub-runs] list failed:', err?.message ?? err);
    return [];
  }
}
