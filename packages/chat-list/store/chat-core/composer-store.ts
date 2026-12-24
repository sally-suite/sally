/**
 * composer-store —— 输入区（composer）的 UI 状态。
 *
 * - 草稿字段（text / placeholder / fileList / preview / dataContextItems / mute）随 ChatProvider
 *   挂载重建（见 resetComposerStore）；
 * - 持久化字段（mode / dataAsContext）读写 localStorage，key 与迁移前的 useLocalStore 一致。
 *
 * 后端无关：只描述 UI 态，不感知请求路由与凭据（见 ./README.md）。
 */
import { create } from 'zustand';
import { setLocalStore } from 'chat-list/local/local';
import { dataContextItemMergeKey } from 'chat-list/utils/data-context-merge';
import type { DataContextItem, IPreview, ModeType } from 'chat-list/types/plugin';
import { readPersisted, resolveSetter, Setter } from './store-utils';

const MODE_KEY = 'sally-chat-mode';
const DATA_AS_CONTEXT_KEY = 'sheet-chat-data-context';

export interface ComposerState {
  text: string;
  setText: Setter<string>;
  placeholder: string;
  setPlaceholder: Setter<string>;
  fileList: File[];
  setFileList: Setter<File[]>;
  preview: IPreview;
  setPreview: Setter<IPreview>;
  dataContextItems: DataContextItem[];
  setDataContextItems: Setter<DataContextItem[]>;
  /** 按 mergeKey 合并（新项覆盖旧项）；内容未变时保留原引用，不触发订阅方刷新 */
  mergeDataContextItems: (items: DataContextItem[]) => void;
  removeDataContextItemByType: (type: string) => void;
  removeDataContextItemByIndex: (index: number) => void;
  removeDataContextItemsBySourceInstanceId: (sourceInstanceId: string) => void;
  dataAsContext: boolean;
  setDataAsContext: (value: boolean) => void;
  mode: { [x: string]: ModeType };
  /** 暴露给消费者的是 setMode(agent, modeType)，只改单个 agent 的模式 */
  setAgentMode: (agent: string, modeType: ModeType) => void;
  mute: boolean;
  setMute: (mute: boolean) => void;
}

const createDraftState = () => ({
  text: '',
  placeholder: '',
  fileList: [] as File[],
  preview: null as IPreview,
  dataContextItems: [] as DataContextItem[],
  mute: false,
});

const createPersistedState = () => ({
  mode: readPersisted<Record<string, ModeType>>(MODE_KEY, {}),
  dataAsContext: readPersisted<boolean>(DATA_AS_CONTEXT_KEY, true),
});

export const useComposerStore = create<ComposerState>()((set, get) => ({
  ...createDraftState(),
  ...createPersistedState(),

  setText: (value) => set({ text: resolveSetter(get().text, value) }),
  setPlaceholder: (value) => set({ placeholder: resolveSetter(get().placeholder, value) }),
  setFileList: (value) => set({ fileList: resolveSetter(get().fileList, value) }),
  setPreview: (value) => set({ preview: resolveSetter(get().preview, value) }),
  setDataContextItems: (value) => set({ dataContextItems: resolveSetter(get().dataContextItems, value) }),

  mergeDataContextItems: (newItems) => set((state) => {
    const keyMap = new Map<string, DataContextItem>();
    for (const item of state.dataContextItems) {
      keyMap.set(dataContextItemMergeKey(item), item);
    }
    for (const item of newItems) {
      keyMap.set(dataContextItemMergeKey(item), item);
    }
    const prev = state.dataContextItems;
    const next = Array.from(keyMap.values());
    if (next.length === prev.length && next.every((item, i) => item === prev[i])) {
      return state;
    }
    return { dataContextItems: next };
  }),
  removeDataContextItemByType: (type) => set((state) => ({
    dataContextItems: state.dataContextItems.filter((item) => item.type !== type),
  })),
  removeDataContextItemByIndex: (index) => set((state) => ({
    dataContextItems: state.dataContextItems.filter((_, i) => i !== index),
  })),
  removeDataContextItemsBySourceInstanceId: (sourceInstanceId) => set((state) => ({
    dataContextItems: state.dataContextItems.filter((item) => item.sourceInstanceId !== sourceInstanceId),
  })),

  setDataAsContext: (value) => {
    setLocalStore(DATA_AS_CONTEXT_KEY, value);
    set({ dataAsContext: value });
  },
  setAgentMode: (agent, modeType) => {
    const mode = { ...get().mode, [agent]: modeType };
    setLocalStore(MODE_KEY, mode);
    set({ mode });
  },
  setMute: (mute) => set({ mute }),
}));

/** ChatProvider（重）挂载时调用：草稿回到初始值，持久化字段重新读取 localStorage。 */
export function resetComposerStore(): void {
  useComposerStore.setState({ ...createDraftState(), ...createPersistedState() });
}

export const selectComposerSnapshot = (s: ComposerState) => ({
  text: s.text,
  setText: s.setText,
  placeholder: s.placeholder,
  setPlaceholder: s.setPlaceholder,
  fileList: s.fileList,
  setFileList: s.setFileList,
  preview: s.preview,
  setPreview: s.setPreview,
  dataContextItems: s.dataContextItems,
  setDataContextItems: s.setDataContextItems,
  mergeDataContextItems: s.mergeDataContextItems,
  removeDataContextItemByType: s.removeDataContextItemByType,
  removeDataContextItemByIndex: s.removeDataContextItemByIndex,
  removeDataContextItemsBySourceInstanceId: s.removeDataContextItemsBySourceInstanceId,
  dataAsContext: s.dataAsContext,
  setDataAsContext: s.setDataAsContext,
  mode: s.mode,
  setAgentMode: s.setAgentMode,
  mute: s.mute,
  setMute: s.setMute,
});

export type ComposerSnapshot = ReturnType<typeof selectComposerSnapshot>;
