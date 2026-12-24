import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getAgentRunState,
  isRunCancelled,
  isServerRunSession,
  isSessionRunning,
  markServerRunSession,
  removeAgentRunState,
  resetRunStore,
  resetServerRunSessions,
  selectRunActivity,
  selectRunStatus,
  selectTyping,
  setActiveRunActivity,
  setActiveRunStatus,
  setActiveRunTyping,
  setRunCancelled,
  subscribeAgentRunStates,
  subscribeRunEnd,
  updateAgentRunState,
  useRunStore,
} from '../run-store';
import { resetSessionStore, useSessionStore } from '../session-store';

beforeEach(() => {
  resetRunStore();
  resetSessionStore();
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

describe('run-store · 当前会话 actions（§5.1-3）', () => {
  it('setActiveRunStatus / setActiveRunTyping / setActiveRunActivity 写入当前会话条目', () => {
    useSessionStore.getState().setActiveSessionId('s1');
    setActiveRunStatus('typing');
    setActiveRunTyping(true);
    setActiveRunActivity('thinking');
    expect(getAgentRunState('s1')).toMatchObject({ status: 'typing', typing: true, activity: 'thinking' });
    expect(getAgentRunState('s2')).toBeUndefined();
  });

  it('空闲会话不因默认值写入而创建条目', () => {
    useSessionStore.getState().setActiveSessionId('idle');
    setActiveRunStatus('done');
    setActiveRunTyping(false);
    setActiveRunActivity(null);
    expect(getAgentRunState('idle')).toBeUndefined();
  });

  it('无 activeSessionId 时为 no-op', () => {
    setActiveRunStatus('typing');
    expect(useRunStore.getState().states).toEqual({});
  });

  it('selectRunActivity 缺省为 null', () => {
    updateAgentRunState('s1', { activity: 'replying' });
    const state = useRunStore.getState();
    expect(selectRunActivity(state, 's1')).toBe('replying');
    expect(selectRunActivity(state, 'unknown')).toBeNull();
    expect(selectRunActivity(state, null)).toBeNull();
  });
});

describe('run-store · subscribeRunEnd', () => {
  it('仅在某会话 status 非 done → done 时通知，并带会话 id', () => {
    const listener = vi.fn();
    subscribeRunEnd(listener);
    updateAgentRunState('s1', { running: true, status: 'typing' });
    expect(listener).not.toHaveBeenCalled();
    updateAgentRunState('s1', { status: 'processing' });
    expect(listener).not.toHaveBeenCalled();
    updateAgentRunState('s1', { running: false, status: 'done' });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith('s1');
  });

  it('条目被移除（视为 done）也通知', () => {
    const listener = vi.fn();
    subscribeRunEnd(listener);
    updateAgentRunState('s1', { running: true, status: 'typing' });
    removeAgentRunState('s1');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith('s1');
  });

  it('其他字段变化（activity/typing）不触发结束通知', () => {
    const listener = vi.fn();
    subscribeRunEnd(listener);
    updateAgentRunState('s1', { running: true, status: 'typing' });
    updateAgentRunState('s1', { activity: 'a' });
    updateAgentRunState('s1', { typing: false });
    expect(listener).not.toHaveBeenCalled();
  });

  it('取消订阅后不再通知', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeRunEnd(listener);
    unsubscribe();
    updateAgentRunState('s1', { running: true, status: 'typing' });
    updateAgentRunState('s1', { status: 'done' });
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('run-store · cancelled 兼容访问器（阶段 6）', () => {
  it('false 且无条目时不创建条目', () => {
    setRunCancelled('s1', false);
    expect(getAgentRunState('s1')).toBeUndefined();
    expect(isRunCancelled('s1')).toBe(false);
    expect(isRunCancelled(undefined)).toBe(false);
  });

  it('true 创建条目并置 cancelled，后续 false 复位', () => {
    setRunCancelled('s1', true);
    expect(isRunCancelled('s1')).toBe(true);
    expect(getAgentRunState('s1')?.cancelled).toBe(true);
    setRunCancelled('s1', false);
    expect(isRunCancelled('s1')).toBe(false);
  });

  it('不覆盖同一条目的其他字段', () => {
    updateAgentRunState('s1', { running: true, status: 'processing' });
    setRunCancelled('s1', true);
    const state = getAgentRunState('s1');
    expect(state?.cancelled).toBe(true);
    expect(state?.running).toBe(true);
    expect(state?.status).toBe('processing');
  });
});
