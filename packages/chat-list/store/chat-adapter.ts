/**
 * chat-adapter —— zustand store 的聚合入口（迁移期长期保留）。
 *
 * 阶段 1：composer / settings / project 三个切片进入 store。
 * 阶段 2：session / run / agent 三个高频切片进入 store（run-store 另由
 * store/agent-run-state.ts 保持原导出 API 不变）。
 * 其余字段仍由 Provider 的 React state 提供，消费者继续经 hook/useChatState()
 * 读取 Context，签名与返回形状不变。
 *
 * useShallow 只能作用于单个 store 的 selector，跨 store 需分别取切片再拼接。
 */
import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { ChatState, IChatPlugin } from 'chat-list/types/plugin';
import { resetComposerStore, selectComposerSnapshot, useComposerStore, ComposerSnapshot } from './chat-core/composer-store';
import { selectSettingsSnapshot, useSettingsStore, SettingsSnapshot } from './chat-core/settings-store';
import { selectProjectSnapshot, useProjectStore, ProjectSnapshot } from './chat-core/project-store';
import {
  resetSessionStore,
  selectSessionMessages,
  selectSessionView,
  useSessionStore,
  SessionMessagesSnapshot,
  SessionViewSnapshot,
} from './chat-core/session-store';
import { resetAgentStore, selectAgentSnapshot, useAgentStore, AgentSnapshot } from './chat-core/agent-store';
import { hydrateSettingsStore } from './chat-core/settings-store';
import { resetServerRunSessions } from './chat-core/run-store';

// 供 hook/useModel 等聚合入口消费者使用（settings-store 的持久化恢复）
export { hydrateSettingsStore };

/**
 * ChatProvider 挂载时调用一次（放在 Provider 顶部，所有 store 订阅之前）：
 * 会话 / agent / 草稿状态按全新会话重建，与迁移前每次挂载重新初始化
 * useState / useLocalStore 的行为一致；run-store 的 per-session 状态保留
 * （后台 run 仍在执行），仅清空 per-instance 的服务端单写者标记。
 */
export function useChatProviderReset(initialPlugins: IChatPlugin[]): void {
  // 必须在 render 期同步初始化（而非 useLayoutEffect）：children 的首帧渲染发生在
  // Provider 返回元素之后、layout effect 之前，若 store 里还是 null / 上一个挂载的
  // 残留状态，子组件会读到错误的 plugin / messages。useState 初始化函数只在挂载时
  // 执行一次（StrictMode 下可能执行两次，reset 本身幂等）。
  useState(() => {
    resetComposerStore();
    resetSessionStore();
    // 阶段 6：plugin.conversationId / memory 改为代理 session-store；预置首个插件的会话 id
    // 与空 memory（等价迁移前 plugin 构造时的 uuid() / memory = []，并避免首帧 render
    // 期间 plugin.memory getter 惰性写 store）。enter 端 initialPlugins 为空时由 loadAgents
    // 后同步 activeSessionId（与迁移前 plugin 加载后 effect 同步一致）。
    const firstPlugin = initialPlugins[0];
    const initialSessionId = firstPlugin ? firstPlugin.conversationId : null;
    useSessionStore.setState({
      activeSessionId: initialSessionId,
      memoryBySession: initialSessionId ? { [initialSessionId]: [] } : {},
    });
    resetAgentStore(initialPlugins);
    resetServerRunSessions();
    return true;
  });
}

export function useComposerState(): ComposerSnapshot {
  return useComposerStore(useShallow(selectComposerSnapshot));
}

export function useSettingsState(): SettingsSnapshot {
  return useSettingsStore(useShallow(selectSettingsSnapshot));
}

export function useProjectState(): ProjectSnapshot {
  return useProjectStore(useShallow(selectProjectSnapshot));
}

export function useSessionMessages(): SessionMessagesSnapshot {
  return useSessionStore(useShallow(selectSessionMessages));
}

export function useSessionView(): SessionViewSnapshot {
  return useSessionStore(useShallow(selectSessionView));
}

export function useAgentState(): AgentSnapshot {
  return useAgentStore(useShallow(selectAgentSnapshot));
}

/**
 * 编排层 actions 的稳定代理（设计文档 §3.2）：读取时转发到最新一次 render 的
 * context.current，自身引用永不变化，不触发订阅 / 重渲染。
 * 高频组件用它拿 sendMsg / newChat / stopAgent / quickReply 等动作，
 * 而无需订阅整个 ChatContext。
 */
let latestContext: ChatState | null = null;

export const chatActions = new Proxy({} as ChatState, {
  get(_target, key) {
    return latestContext?.[key as keyof ChatState];
  },
});

/** 编排层每次 render 构造 context.current 后调用。 */
export function bindChatActions(context: ChatState): void {
  latestContext = context;
}
