import { beforeEach, describe, expect, it } from 'vitest';
import {
  getSessionProjectRef,
  resetSessionStore,
  setSessionProjectRef,
  useSessionStore,
} from '../session-store';
import type { IChatMessage } from 'chat-list/types/message';

const msg = (id: string, content = 'hi') => ({ _id: id, type: 'text' as const, content, role: 'user' as const });

beforeEach(() => {
  resetSessionStore();
  window.sessionStorage.clear();
});

describe('session-store · 消息列表', () => {
  it('appendMsg 生成默认字段并追加', () => {
    useSessionStore.getState().appendMsg({ type: 'text', content: 'hello' });
    const { messages } = useSessionStore.getState();
    expect(messages).toHaveLength(1);
    expect(messages[0]._id).toBeTruthy();
    expect(messages[0].position).toBe('left');
    expect(messages[0].createdAt).toBeTypeOf('number');
  });

  it('appendMsg 按 _id 幂等：重复 id 原地更新而不是重复追加', () => {
    useSessionStore.getState().appendMsg(msg('m1', 'first'));
    useSessionStore.getState().appendMsg(msg('m1', 'second'));
    const { messages } = useSessionStore.getState();
    expect(messages).toHaveLength(1);
    expect(messages[0].content).toBe('second');
  });

  it('updateMsg 原地更新；deleteMsg 移除后同一 id 可再次追加', () => {
    useSessionStore.getState().appendMsg(msg('m1', 'a'));
    useSessionStore.getState().updateMsg('m1', { content: 'b' });
    expect(useSessionStore.getState().messages[0].content).toBe('b');
    expect(useSessionStore.getState().messages[0]._id).toBe('m1');

    useSessionStore.getState().deleteMsg('m1');
    expect(useSessionStore.getState().messages).toHaveLength(0);
    useSessionStore.getState().appendMsg(msg('m1', 'c'));
    expect(useSessionStore.getState().messages).toHaveLength(1);
  });

  it('prependMsgs 前插并登记去重守卫', () => {
    useSessionStore.getState().appendMsg(msg('m2', 'b'));
    useSessionStore.getState().prependMsgs([msg('m1', 'a') as IChatMessage]);
    expect(useSessionStore.getState().messages.map((m) => m._id)).toEqual(['m1', 'm2']);
    useSessionStore.getState().appendMsg(msg('m1', 'a2'));
    expect(useSessionStore.getState().messages).toHaveLength(2);
  });

  it('resetList 替换列表并重置去重守卫', () => {
    useSessionStore.getState().appendMsg(msg('m1', 'a'));
    useSessionStore.getState().resetList([]);
    expect(useSessionStore.getState().messages).toEqual([]);
    useSessionStore.getState().appendMsg(msg('m1', 'new'));
    expect(useSessionStore.getState().messages).toHaveLength(1);
  });
});

describe('session-store · typing 气泡', () => {
  it('setTyping(true) 追加 typing 气泡，setTyping(false) 移除', () => {
    useSessionStore.getState().setTyping(true);
    expect(useSessionStore.getState().typing).toBe(true);
    expect(useSessionStore.getState().messages).toHaveLength(1);
    expect(useSessionStore.getState().messages[0]._id).toBe('_TYPING_');
    expect(useSessionStore.getState().messages[0].type).toBe('typing');

    // 重复 setTyping(true) 不重复追加
    useSessionStore.getState().setTyping(true);
    expect(useSessionStore.getState().messages).toHaveLength(1);

    useSessionStore.getState().setTyping(false);
    expect(useSessionStore.getState().typing).toBe(false);
    expect(useSessionStore.getState().messages).toHaveLength(0);
  });

  it('typing 期间 appendMsg 替换 typing 气泡并清除 typing 标记', () => {
    useSessionStore.getState().setTyping(true);
    useSessionStore.getState().appendMsg(msg('m1', 'reply'));
    const state = useSessionStore.getState();
    expect(state.typing).toBe(false);
    expect(state.messages).toHaveLength(1);
    expect(state.messages[0]._id).toBe('m1');
    expect(state.messages[0].content).toBe('reply');
  });
});

describe('session-store · 视图与会话 id', () => {
  it('setActiveSessionId / setViewMode / setChatTree', () => {
    const store = useSessionStore.getState();
    store.setActiveSessionId('s1');
    store.setViewMode('tree');
    store.setChatTree({ rootId: 'r', activeNodeId: 'r', currentTurnId: null, nodes: {} } as any);
    expect(useSessionStore.getState().activeSessionId).toBe('s1');
    expect(useSessionStore.getState().viewMode).toBe('tree');
    expect(useSessionStore.getState().chatTree?.rootId).toBe('r');
  });

  it('resetSessionStore 恢复初始状态', () => {
    const store = useSessionStore.getState();
    store.appendMsg(msg('m1', 'a'));
    store.setTyping(true);
    store.setActiveSessionId('s1');
    store.setViewMode('trace');
    resetSessionStore();
    const state = useSessionStore.getState();
    expect(state.messages).toEqual([]);
    expect(state.typing).toBe(false);
    expect(state.activeSessionId).toBeNull();
    expect(state.viewMode).toBe('linear');
    expect(state.chatTree).toBeNull();
    expect(state.projectRefBySession).toEqual({});
  });
});

describe('session-store · 会话项目引用（§5.5）', () => {
  it('setSessionProjectRef 写入内存与 sessionStorage，getSessionProjectRef 可读', () => {
    setSessionProjectRef('s1', { projectId: 3, backend: 'remote', sourceId: 'src-a' });
    expect(getSessionProjectRef('s1')).toEqual({ projectId: 3, backend: 'remote', sourceId: 'src-a' });
    expect(JSON.parse(window.sessionStorage.getItem('sally-session-project-ref:s1')!)).toEqual({
      projectId: 3,
      backend: 'remote',
      sourceId: 'src-a',
    });
  });

  it('刷新（内存清空）后从 sessionStorage 恢复', () => {
    setSessionProjectRef('s1', { projectId: 1, backend: 'desktop', deviceId: 'dev-1' });
    resetSessionStore();
    expect(useSessionStore.getState().projectRefBySession).toEqual({});
    expect(getSessionProjectRef('s1')).toEqual({ projectId: 1, backend: 'desktop', deviceId: 'dev-1' });
  });

  it('传 undefined 清除该会话引用', () => {
    setSessionProjectRef('s1', { projectId: 1, backend: 'local' });
    setSessionProjectRef('s1', undefined);
    expect(getSessionProjectRef('s1')).toBeUndefined();
    expect(window.sessionStorage.getItem('sally-session-project-ref:s1')).toBeNull();
  });
});
