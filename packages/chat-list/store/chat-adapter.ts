/**
 * chat-adapter —— zustand store 的聚合入口（迁移期长期保留）。
 *
 * 阶段 1：composer / settings / project 三个切片已经进入 store，ChatProvider 与
 * useModel / useProject 通过这里订阅整片快照；其余字段仍由 Provider 的 React state
 * 提供，消费者继续经 hook/useChatState() 读取 Context，签名与返回形状不变。
 * 后续阶段把其余切片迁入 store 后，useChatState() 在这里由各切片拼装。
 *
 * useShallow 只能作用于单个 store 的 selector，跨 store 需分别取切片再拼接。
 */
import { useLayoutEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { resetComposerStore, selectComposerSnapshot, useComposerStore, ComposerSnapshot } from './chat-core/composer-store';
import { selectSettingsSnapshot, useSettingsStore, SettingsSnapshot } from './chat-core/settings-store';
import { selectProjectSnapshot, useProjectStore, ProjectSnapshot } from './chat-core/project-store';

export function useComposerState(): ComposerSnapshot {
  // ChatProvider（重）挂载：草稿状态按「默认值 + localStorage」重建，与迁移前
  // 每次挂载重新初始化 useState / useLocalStore 的行为一致。
  useLayoutEffect(() => {
    resetComposerStore();
  }, []);
  return useComposerStore(useShallow(selectComposerSnapshot));
}

export function useSettingsState(): SettingsSnapshot {
  return useSettingsStore(useShallow(selectSettingsSnapshot));
}

export function useProjectState(): ProjectSnapshot {
  return useProjectStore(useShallow(selectProjectSnapshot));
}
