/**
 * settings-store —— 模型设置（当前模型 / provider / 深度思考开关）。
 *
 * 只保存状态与 localStorage 持久化；带副作用的写入（同步用户属性到服务端等）
 * 留在 hook/useModel，由它调用这里的 setter。
 */
import { create } from 'zustand';
import { DEFAULT_MODEL } from 'chat-list/config/llm';
import { ENABLE_THINKING, setLocalStore } from 'chat-list/local/local';
import type { GptModel } from 'chat-list/types/chat';
import { readPersisted } from './store-utils';

export interface SettingsState {
  model: GptModel;
  setModel: (model: GptModel) => void;
  provider: string;
  setProvider: (provider: string) => void;
  enableThinking: boolean;
  /** 同时写入 localStorage（key 与迁移前一致） */
  setEnableThinking: (enable: boolean) => void;
}

const readEnableThinking = () => readPersisted<boolean>(ENABLE_THINKING, false);

export const useSettingsStore = create<SettingsState>()((set) => ({
  model: DEFAULT_MODEL,
  provider: '',
  enableThinking: readEnableThinking(),

  setModel: (model) => set({ model }),
  setProvider: (provider) => set({ provider }),
  setEnableThinking: (enable) => {
    setLocalStore(ENABLE_THINKING, enable);
    set({ enableThinking: enable });
  },
}));

/** 重新读取持久化字段；在 Provider 挂载时调用，与迁移前 useLocalStore 的挂载时机一致。 */
export function hydrateSettingsStore(): void {
  useSettingsStore.setState({ enableThinking: readEnableThinking() });
}

export function resetSettingsStore(): void {
  useSettingsStore.setState({ model: DEFAULT_MODEL, provider: '', enableThinking: readEnableThinking() });
}

export const selectSettingsSnapshot = (s: SettingsState) => ({
  model: s.model,
  setModel: s.setModel,
  provider: s.provider,
  setProvider: s.setProvider,
  enableThinking: s.enableThinking,
  setEnableThinking: s.setEnableThinking,
});

export type SettingsSnapshot = ReturnType<typeof selectSettingsSnapshot>;
