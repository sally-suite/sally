import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getAgentRunState,
  isServerRunSession,
  isSessionRunning,
  markServerRunSession,
  removeAgentRunState,
  resetRunStore,
  resetServerRunSessions,
  selectRunStatus,
  selectTyping,
  subscribeAgentRunStates,
  updateAgentRunState,
  useRunStore,
} from '../run-store';

beforeEach(() => {
  resetRunStore();
});

describe('run-store · per-session 状态', () => {
  it('updateAgentRunState 按 idle 初值创建条目并合并 patch', () => {
    updateAgentRunState('s1', { running: true, status: 'typing', typing: true });
    expect(getAgentRunState('s1')).toEqual({
      running: true,
      attached: false,
      status: 'typing',
      activity: null,
      typing: true,
      cancelled: false,
    });
    updateAgentRunState('s1', { activity: 'thinking' });
    expect(getAgentRunState('s1')?.activity).toBe('thinking');
    expect(getAgentRunState('s1')?.running).toBe(true);
  });

  it('不同会话互不影响', () => {
    updateAgentRunState('s1', { running: true });
    updateAgentRunState('s2', { running: false });
    expect(isSessionRunning('s1')).toBe(true);
    expect(isSessionRunning('s2')).toBe(false);
    expect(isSessionRunning(undefined)).toBe(false);
    expect(getAgentRunState(undefined)).toBeUndefined();
  });

  it('无实际变化的 patch 不写 store、不通知订阅者', () => {
    updateAgentRunState('s1', { running: true, status: 'typing' });
    const listener = vi.fn();
    const unsubscribe = subscribeAgentRunStates(listener);
    // 流式逐 token 场景：相同 patch 反复提交
    updateAgentRunState('s1', { running: true, status: 'typing' });
    expect(listener).not.toHaveBeenCalled();
    updateAgentRunState('s1', { activity: 'replying' });
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    updateAgentRunState('s1', { activity: 'done' });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('removeAgentRunState 整条移除并通知', () => {
    updateAgentRunState('s1', { running: true });
    const listener = vi.fn();
    subscribeAgentRunStates(listener);
    removeAgentRunState('s1');
    expect(getAgentRunState('s1')).toBeUndefined();
    expect(listener).toHaveBeenCalledTimes(1);
    // 不存在的会话移除不触发通知
    removeAgentRunState('s1');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('selectRunStatus / selectTyping 缺省为 done / false', () => {
    updateAgentRunState('s1', { status: 'processing', typing: true });
    const state = useRunStore.getState();
    expect(selectRunStatus(state, 's1')).toBe('processing');
    expect(selectTyping(state, 's1')).toBe(true);
    expect(selectRunStatus(state, 'unknown')).toBe('done');
    expect(selectRunStatus(state, null)).toBe('done');
    expect(selectTyping(state, undefined)).toBe(false);
  });
});

describe('run-store · 服务端单写者标记', () => {
  it('markServerRunSession / isServerRunSession', () => {
    expect(isServerRunSession('s1')).toBe(false);
    markServerRunSession('s1');
    expect(isServerRunSession('s1')).toBe(true);
    expect(isServerRunSession(undefined)).toBe(false);
  });

  it('标记变化不触发 per-session 状态订阅者', () => {
    const listener = vi.fn();
    subscribeAgentRunStates(listener);
    markServerRunSession('s1');
    expect(listener).not.toHaveBeenCalled();
  });

  it('resetServerRunSessions 只清标记，保留 per-session 状态', () => {
    markServerRunSession('s1');
    updateAgentRunState('s1', { running: true });
    resetServerRunSessions();
    expect(isServerRunSession('s1')).toBe(false);
    expect(isSessionRunning('s1')).toBe(true);
  });
});
