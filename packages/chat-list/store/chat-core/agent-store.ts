/**
 * agent-store —— 当前 agent（plugin）与 agent 工具列表、快捷回复。
 *
 * 低频切片。plugin 对象仍保留引用（阶段 6 插件瘦身时改为 pluginId + 能力描述）；
 * 带副作用的写入（localStorage 持久化）留在 hook/useAgentTools。
 */
import { create } from 'zustand';
import type { IChatPlugin, IAgentToolItem } from 'chat-list/types/plugin';
import type { QuickReplyItem } from 'chat-list/types/message';

export interface AgentState {
  plugins: IChatPlugin[];
  plugin: IChatPlugin | null;
  agentTools: IAgentToolItem[];
  colAgents: IAgentToolItem[];
  replies: QuickReplyItem[];
  /** 首屏 loading 门：desk 隐私检查完成 / enter loadAgents 完成后释放 */
  loading: boolean;
  setPlugins: (plugins: IChatPlugin[]) => void;
  setPlugin: (plugin: IChatPlugin | null) => void;
  setAgentTools: (tools: IAgentToolItem[]) => void;
  setAgentTool: (id: string, enable: boolean) => void;
  setColAgents: (agents: IAgentToolItem[]) => void;
  setColAgent: (id: string, enable: boolean) => void;
  setReplies: (replies: QuickReplyItem[]) => void;
  setLoading: (loading: boolean) => void;
}

export const useAgentStore = create<AgentState>()((set, get) => ({
  plugins: [],
  plugin: null,
  agentTools: [],
  colAgents: [],
  replies: [],
  loading: true,

  setPlugins: (plugins) => set({ plugins }),
  setPlugin: (plugin) => set({ plugin }),
  setAgentTools: (agentTools) => set({ agentTools }),
  setAgentTool: (id, enable) => {
    const { agentTools } = get();
    if (enable) {
      if (agentTools.find((item) => item.id === id)) {
        return;
      }
      set({ agentTools: [...agentTools, { id, enable }] });
    } else {
      set({ agentTools: agentTools.filter((item) => item.id !== id) });
    }
  },
  setColAgents: (colAgents) => set({ colAgents }),
  setColAgent: (id, enable) => {
    set((state) => ({
      colAgents: state.colAgents.map((item) => (item.id === id ? { ...item, enable } : item)),
    }));
  },
  setReplies: (replies) => set({ replies }),
  setLoading: (loading) => set({ loading }),
}));

/** ChatProvider（重）挂载时调用：plugins 来自 props，其余状态按初始值重建。 */
export function resetAgentStore(initialPlugins: IChatPlugin[] = []): void {
  useAgentStore.setState({
    plugins: initialPlugins,
    plugin: initialPlugins[0] ?? null,
    agentTools: [],
    colAgents: [],
    replies: [],
    loading: true,
  });
}

export const selectAgentSnapshot = (s: AgentState) => ({
  plugins: s.plugins,
  setPlugins: s.setPlugins,
  plugin: s.plugin,
  setPlugin: s.setPlugin,
  agentTools: s.agentTools,
  colAgents: s.colAgents,
  setAgentTools: s.setAgentTools,
  setAgentTool: s.setAgentTool,
  setColAgents: s.setColAgents,
  setColAgent: s.setColAgent,
  replies: s.replies,
  setReplies: s.setReplies,
  loading: s.loading,
  setLoading: s.setLoading,
});

export type AgentSnapshot = ReturnType<typeof selectAgentSnapshot>;
