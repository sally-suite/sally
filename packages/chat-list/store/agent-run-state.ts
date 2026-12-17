/**
 * Per-session agent run state（每个会话一个任务：一个会话最多一个 live run）。
 *
 * 运行状态按 sessionId 存储、跨会话互不影响。runServerAgentLoop 的事件写入
 * 总是先更新这里——后台运行的会话也有实时状态，供会话列表显示「运行中」
 * 标记；chatContext 再把「当前会话」的条目同步到全局 UI（status / typing /
 * agentActivity），composer 因此只反映当前会话，不再被其他会话的 run 卡住。
 *
 * @module store/agent-run-state
 */
import { useEffect, useState } from 'react';

export interface AgentRunState {
  /** 会话是否有 live run（含后台运行、发起端已切走的） */
  running: boolean;
  /** 本实例是否有该会话的活跃 SSE 流在喂数据（僵尸流 = true） */
  attached: boolean;
  /** composer 按钮状态视图：typing/processing（运行中）或 done（空闲） */
  status: 'typing' | 'processing' | 'done';
  /** agent 活动提示文案（等待模型 / 回复中等），null 表示无 */
  activity: string | null;
  /** 是否正在显示 typing 气泡 */
  typing: boolean;
  /** 用户主动停止后、下一次 run 开始前为 true（抑制旧循环回退 / isStaleRun） */
  cancelled: boolean;
}

const IDLE: AgentRunState = { running: false, attached: false, status: 'done', activity: null, typing: false, cancelled: false };

const runStates = new Map<string, AgentRunState>();
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // 单个订阅者异常不能影响其他订阅者
    }
  }
}

/** Merge-patch 一个会话的运行状态；条目不存在则按 idle 初值创建。 */
export function updateAgentRunState(sessionId: string, patch: Partial<AgentRunState>): void {
  if (!sessionId) return;
  const prev = runStates.get(sessionId);
  const next: AgentRunState = { ...(prev ?? IDLE), ...patch };
  if (prev) {
    // 高频流事件（message.delta 每个 token）会提交与上次相同的 patch：
    // 内容无实际变化时不写 Map、不通知——否则订阅组件（会话列表/侧栏）
    // 会在流式期间逐 token 重渲染。
    let changed = false;
    for (const key of Object.keys(next) as (keyof AgentRunState)[]) {
      if (next[key] !== prev[key]) {
        changed = true;
        break;
      }
    }
    if (!changed) return;
  }
  runStates.set(sessionId, next);
  notify();
}

export function getAgentRunState(sessionId?: string): AgentRunState | undefined {
  return sessionId ? runStates.get(sessionId) : undefined;
}

/** 会话是否有 live run（含后台运行）。 */
export function isSessionRunning(sessionId?: string): boolean {
  return !!sessionId && runStates.get(sessionId)?.running === true;
}

/** 整条移除（会话被终止/重置时用）。 */
export function removeAgentRunState(sessionId?: string): void {
  if (!sessionId) return;
  if (runStates.delete(sessionId)) notify();
}

export function subscribeAgentRunStates(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** React 绑定：任一会话状态变化时重渲染，返回快照（会话列表「运行中」标记用）。 */
export function useAgentRunStates(): Map<string, AgentRunState> {
  const [snapshot, setSnapshot] = useState(() => new Map(runStates));
  useEffect(() => subscribeAgentRunStates(() => setSnapshot(new Map(runStates))), []);
  return snapshot;
}
