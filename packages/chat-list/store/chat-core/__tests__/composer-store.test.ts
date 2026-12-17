import { beforeEach, describe, expect, it } from 'vitest';
import { useComposerStore, resetComposerStore } from '../composer-store';

const local = window.localStorage;
const item = (type: string, data: any) => ({ type, data });

beforeEach(() => {
  local.clear();
  resetComposerStore();
});

describe('composer-store · 草稿字段', () => {
  it('setText 兼容直接传值与函数式更新', () => {
    useComposerStore.getState().setText('a');
    useComposerStore.getState().setText((prev) => prev + 'b');
    expect(useComposerStore.getState().text).toBe('ab');
  });

  it('resetComposerStore 清空草稿', () => {
    const store = useComposerStore.getState();
    store.setText('draft');
    store.setFileList([new File(['x'], 'a.txt')]);
    store.setMute(true);
    resetComposerStore();
    const state = useComposerStore.getState();
    expect(state.text).toBe('');
    expect(state.fileList).toEqual([]);
    expect(state.mute).toBe(false);
  });
});

describe('composer-store · dataContextItems', () => {
  it('mergeDataContextItems：mergeKey（type + data）相同的项被新对象覆盖，其余追加', () => {
    const store = useComposerStore.getState();
    store.mergeDataContextItems([item('a', '1'), item('b', '1')]);
    store.mergeDataContextItems([{ ...item('a', '1'), hint: 'new' }, item('c', '1')]);
    expect(useComposerStore.getState().dataContextItems).toEqual([
      { ...item('a', '1'), hint: 'new' },
      item('b', '1'),
      item('c', '1'),
    ]);
  });

  it('mergeDataContextItems 内容未变时保留原引用', () => {
    const store = useComposerStore.getState();
    const items = [item('a', '1')];
    store.mergeDataContextItems(items);
    const before = useComposerStore.getState().dataContextItems;
    store.mergeDataContextItems([items[0]]);
    expect(useComposerStore.getState().dataContextItems).toBe(before);
  });

  it('按 type / index / sourceInstanceId 移除', () => {
    const store = useComposerStore.getState();
    store.setDataContextItems([
      { ...item('a', '1'), sourceInstanceId: 's1' },
      item('b', '1'),
      { ...item('c', '1'), sourceInstanceId: 's2' },
    ]);
    store.removeDataContextItemByType('b');
    store.removeDataContextItemByIndex(0);
    store.removeDataContextItemsBySourceInstanceId('s2');
    expect(useComposerStore.getState().dataContextItems).toEqual([]);
  });
});

describe('composer-store · 持久化字段', () => {
  it('mode / dataAsContext 初值来自 localStorage，缺省时用默认值', () => {
    local.setItem('sheet-chat-data-context', 'false');
    resetComposerStore();
    expect(useComposerStore.getState().dataAsContext).toBe(false);
    expect(useComposerStore.getState().mode).toEqual({});
  });

  it('setAgentMode 只更新单个 agent 并写回 localStorage', () => {
    const store = useComposerStore.getState();
    store.setAgentMode('coder', 'custom');
    store.setAgentMode('writer', 'chat');
    expect(useComposerStore.getState().mode).toEqual({ coder: 'custom', writer: 'chat' });
    expect(JSON.parse(local.getItem('sally-chat-mode')!)).toEqual({ coder: 'custom', writer: 'chat' });
  });

  it('setDataAsContext 写回 localStorage，重置后仍能读到', () => {
    useComposerStore.getState().setDataAsContext(false);
    resetComposerStore();
    expect(useComposerStore.getState().dataAsContext).toBe(false);
    expect(local.getItem('sheet-chat-data-context')).toBe('false');
  });
});
