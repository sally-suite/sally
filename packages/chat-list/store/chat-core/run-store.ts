/**
 * run-store —— 按会话存储的运行状态（每个会话最多一个 live run）。
 *
 * 吸收原 store/agent-run-state.ts 的 Map 模式，状态所有权移交到 zustand。
 * 原模块保留为 re-export 薄层：updateAgentRunState / getAgentRunState /
 * isSessionRunning / removeAgentRunState / subscribeAgentRunStates /
 * useAgentRunStates 的签名与引用语义保持不变。
 *
 * 只存 UI 态，不存 BackendScope；后端绑定见设计文档 §5.5。
 */
import { useMemo } from 'react';
import { create } from 'zustand';
import type { IChatStatus } from 'chat-list/types/plugin';
import { useSessionStore } from './session-store';

export interface AgentRunState {
  /** 会话是否有 live run（含后台运行、发起端已切走的） */
  running: boolean;
  /** 本实例是否有该会话的活跃 SSE 流在喂数据（僵尸流 = true） */
  attached: boolean;
  /** composer 按钮状态视图：typing/processing（运行中）或 done（空闲） */
  status: IChatStatus;
  /** agent 活动提示文案（等待模型 / 回复中等），null 表示无 */
  activity: string | null;
  /** 是否正在显示 typing 气泡 */
  typing: boolean;
  /** 用户主动停止后、下一次 run 开始前为 true（抑制旧循环回退 / isStaleRun） */
  cancelled: boolean;
}

const IDLE: AgentRunState = { running: false, attached: false, status: 'done', activity: null, typing: false, cancelled: false };

export interface RunState {
  /** sessionId → 该会话的运行状态（仅存在活跃/有记录的会话） */
  states: Record<string, AgentRunState>;
  /** 服务端 agent-loop 作为该会话唯一写者的标记（原 chatContext 的 serverRunSessionsRef） */
  serverRunSessions: Record<string, true>;
}

export const useRunStore = create<RunState>()(() => ({
  states: {},
  serverRunSessions: {},
}));

/** Merge-patch 一个会话的运行状态；条目不存在则按 idle 初值创建。 */
export function updateAgentRunState(sessionId: string, patch: Partial<AgentRunState>): void {
  if (!sessionId) return;
  useRunStore.setState((state) => {
    const prev = state.states[sessionId];
    const next: AgentRunState = { ...(prev ?? IDLE), ...patch };
    if (prev) {
      // 高频流事件（message.delta 每个 token）会提交与上次相同的 patch：
      // 内容无实际变化时不写 store、不通知——否则订阅组件（会话列表/侧栏）
      // 会在流式期间逐 token 重渲染。
      let changed = false;
      for (const key of Object.keys(next) as (keyof AgentRunState)[]) {
        if (next[key] !== prev[key]) {
          changed = true;
          break;
        }
      }
      if (!changed) return state;
    }
    return { ...state, states: { ...state.states, [sessionId]: next } };
  });
}

export function getAgentRunState(sessionId?: string): AgentRunState | undefined {
  return sessionId ? useRunStore.getState().states[sessionId] : undefined;
}

/** 兼容 plugin.stopped 读取：该会话是否已被用户停止 */
export function isRunCancelled(sessionId?: string): boolean {
  return !!sessionId && useRunStore.getState().states[sessionId]?.cancelled === true;
}

/** 兼容 plugin.stopped 写入：false 且无条目时不创建条目 */
export function setRunCancelled(sessionId: string | undefined, cancelled: boolean): void {
  if (!sessionId) return;
  if (!cancelled && !useRunStore.getState().states[sessionId]) return;
  updateAgentRunState(sessionId, { cancelled });
}

/** 会话是否有 live run（含后台运行）。 */
export function isSessionRunning(sessionId?: string): boolean {
  return !!sessionId && useRunStore.getState().states[sessionId]?.running === true;
}

/** 整条移除（会话被终止/重置时用）。 */
export function removeAgentRunState(sessionId?: string): void {
  if (!sessionId) return;
  useRunStore.setState((state) => {
    if (!(sessionId in state.states)) return state;
    const states = { ...state.states };
    delete states[sessionId];
    return { ...state, states };
  });
}

export function subscribeAgentRunStates(listener: () => void): () => void {
  return useRunStore.subscribe((state, prev) => {
    if (state.states !== prev.states) listener();
  });
}

/** React 绑定：任一会话状态变化时重渲染，返回快照（会话列表「运行中」标记用）。 */
export function useAgentRunStates(): Map<string, AgentRunState> {
  const states = useRunStore((s) => s.states);
  return useMemo(() => new Map(Object.entries(states)), [states]);
}

// ─── 服务端 agent-loop 单写者标记 ──────────────────────────────────────
export function markServerRunSession(sessionId: string): void {
  if (!sessionId) return;
  useRunStore.setState((state) => (
    state.serverRunSessions[sessionId]
      ? state
      : { ...state, serverRunSessions: { ...state.serverRunSessions, [sessionId]: true } }
  ));
}

export function isServerRunSession(sessionId?: string): boolean {
  return !!sessionId && useRunStore.getState().serverRunSessions[sessionId] === true;
}

export function resetServerRunSessions(): void {
  useRunStore.setState((state) => (
    Object.keys(state.serverRunSessions).length === 0 ? state : { ...state, serverRunSessions: {} }
  ));
}

// ─── 写入「当前会话」（activeSessionId）的 actions ────────────────────────
// 插件 this.context.setStatus / setTyping / setAgentActivity 的语义不变：
// 写入当前会话对应的条目；没有条目的空闲会话不因默认值写入而创建条目。
function patchActiveRun(patch: Partial<AgentRunState>): void {
  const sessionId = useSessionStore.getState().activeSessionId;
  if (!sessionId) return;
  const prev = useRunStore.getState().states[sessionId];
  if (!prev) {
    const isNoop = (Object.keys(patch) as (keyof AgentRunState)[]).every((k) => patch[k] === IDLE[k]);
    if (isNoop) return;
  }
  updateAgentRunState(sessionId, patch);
}

/** context.setStatus：写入当前会话的 status */
export function setActiveRunStatus(status: IChatStatus): void {
  patchActiveRun({ status });
}

/** context.setTyping：写入当前会话的 typing（是否显示 typing 气泡） */
export function setActiveRunTyping(typing: boolean): void {
  patchActiveRun({ typing });
}

/** context.setAgentActivity：写入当前会话的 agent 活动文案 */
export function setActiveRunActivity(activity: string | null): void {
  patchActiveRun({ activity });
}

// ─── Selectors（只读 run-store；当前会话投影由组合 hook 提供）──────────────
export const selectRunStatus = (s: RunState, sessionId: string | null | undefined): IChatStatus =>
  (sessionId ? s.states[sessionId]?.status : undefined) ?? 'done';

export const selectTyping = (s: RunState, sessionId: string | null | undefined): boolean =>
  (sessionId ? s.states[sessionId]?.typing : undefined) ?? false;

export const selectRunActivity = (s: RunState, sessionId: string | null | undefined): string | null =>
  (sessionId ? s.states[sessionId]?.activity : undefined) ?? null;

/** 组合 hook：当前会话的 status / typing（跨 session-store 与 run-store，不在 selector 内级联订阅）。 */
export function useActiveRunStatus(): { status: IChatStatus; typing: boolean } {
  const activeSessionId = useSessionStore((s) => s.activeSessionId);
  const status = useRunStore((s) => selectRunStatus(s, activeSessionId));
  const typing = useRunStore((s) => selectTyping(s, activeSessionId));
  return { status, typing };
}

/** 清空全部 per-session 运行状态（测试隔离用；Provider 重挂载不调用，保留后台 run 状态）。 */
export function resetRunStore(): void {
  useRunStore.setState({ states: {}, serverRunSessions: {} });
}

export const selectRunSnapshot = (s: RunState) => ({ states: s.states });
export type RunSnapshot = ReturnType<typeof selectRunSnapshot>;

/**
 * 订阅「某个会话的 run 结束」：status 从非 done 变为 done（或条目被移除视为 done）。
 * 编排层挂一次，用于替代原来基于 ref 的 status 变更追踪（设计文档 §5.1-4）。
 * 回调参数为结束的会话 id；返回取消订阅函数。
 */
export function subscribeRunEnd(
  listener: (sessionId: string) => void,
): () => void {
  return useRunStore.subscribe((state, prev) => {
    if (state.states === prev.states) return;
    for (const sessionId of Object.keys(prev.states)) {
      const before = prev.states[sessionId]?.status;
      const after = state.states[sessionId]?.status ?? 'done';
      if (before !== 'done' && after === 'done') {
        listener(sessionId);
      }
    }
  });
}
