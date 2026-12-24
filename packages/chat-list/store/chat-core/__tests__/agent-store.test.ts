import { beforeEach, describe, expect, it } from 'vitest';
import { resetAgentStore, useAgentStore } from '../agent-store';
import type { IChatPlugin } from 'chat-list/types/plugin';

const plugin = (action: string) => ({ action, name: action } as IChatPlugin);

beforeEach(() => {
  resetAgentStore([]);
});

describe('agent-store', () => {
  it('resetAgentStore 用初始 plugins 初始化并清空其余状态', () => {
    resetAgentStore([plugin('a'), plugin('b')]);
    const state = useAgentStore.getState();
    expect(state.plugins.map((p) => p.action)).toEqual(['a', 'b']);
    expect(state.plugin?.action).toBe('a');
    expect(state.agentTools).toEqual([]);
    expect(state.colAgents).toEqual([]);
    expect(state.replies).toEqual([]);
    expect(state.loading).toBe(true);
  });

  it('setLoading 控制首屏 loading 门', () => {
    useAgentStore.getState().setLoading(false);
    expect(useAgentStore.getState().loading).toBe(false);
    resetAgentStore([]);
    expect(useAgentStore.getState().loading).toBe(true);
  });

  it('resetAgentStore 无初始 plugins 时 plugin 为 null', () => {
    resetAgentStore();
    expect(useAgentStore.getState().plugin).toBeNull();
  });

  it('setPlugins / setPlugin / setReplies', () => {
    const store = useAgentStore.getState();
    store.setPlugins([plugin('a'), plugin('b')]);
    store.setPlugin(plugin('b'));
    store.setReplies([{ name: 'q1' }]);
    const state = useAgentStore.getState();
    expect(state.plugins).toHaveLength(2);
    expect(state.plugin?.action).toBe('b');
    expect(state.replies).toEqual([{ name: 'q1' }]);
  });

  it('setAgentTool 添加、去重、移除', () => {
    const store = useAgentStore.getState();
    store.setAgentTool('t1', true);
    store.setAgentTool('t1', true);
    expect(useAgentStore.getState().agentTools).toEqual([{ id: 't1', enable: true }]);
    store.setAgentTool('t2', true);
    expect(useAgentStore.getState().agentTools).toHaveLength(2);
    store.setAgentTool('t1', false);
    expect(useAgentStore.getState().agentTools.map((t) => t.id)).toEqual(['t2']);
  });

  it('setColAgent 切换单个条目的 enable', () => {
    const store = useAgentStore.getState();
    store.setColAgents([
      { id: 'c1', name: 'c1', enable: true },
      { id: 'c2', name: 'c2', enable: true },
    ]);
    store.setColAgent('c2', false);
    expect(useAgentStore.getState().colAgents).toEqual([
      { id: 'c1', name: 'c1', enable: true },
      { id: 'c2', name: 'c2', enable: false },
    ]);
  });
});
