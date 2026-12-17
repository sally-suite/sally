import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getActiveBackendScope: vi.fn(),
  resolveScopeForSourceRef: vi.fn(),
  getActiveRelayScope: vi.fn(),
  getRemoteSources: vi.fn(),
}));

vi.mock('chat-list/service/backend-scope', () => ({
  getActiveBackendScope: mocks.getActiveBackendScope,
  normalizeBaseUrl: (url: string) => (url || '').trim().replace(/\/+$/, ''),
  resolveScopeForSourceRef: mocks.resolveScopeForSourceRef,
}));
vi.mock('chat-list/service/relay-scope', () => ({
  getActiveRelayScope: mocks.getActiveRelayScope,
}));
vi.mock('chat-list/local/remote', () => ({
  getRemoteSources: mocks.getRemoteSources,
}));

import { rememberSessionProjectRef, sessionRequestScope } from 'chat-list/service/session-scope';
import { resetSessionStore, getSessionProjectRef } from '../session-store';

const LOCAL = { kind: 'local', baseUrl: '', getToken: async () => '' };
const REMOTE = { kind: 'remote', baseUrl: 'https://ent.example.com', getToken: async () => '' };

beforeEach(() => {
  resetSessionStore();
  window.sessionStorage.clear();
  window.localStorage.clear();
  mocks.getActiveBackendScope.mockReturnValue(LOCAL);
  mocks.getActiveRelayScope.mockReturnValue(null);
  mocks.getRemoteSources.mockReturnValue([]);
  mocks.resolveScopeForSourceRef.mockImplementation((ref: any) => {
    if (ref?.sourceId) return { kind: 'remote', baseUrl: 'https://src.example.com', getToken: async () => '' };
    if (ref?.backend === 'remote') return REMOTE;
    return LOCAL;
  });
});

describe('session-scope · 记录项目引用', () => {
  it('desk 本地作用域 → backend local，并带 current_project.id', () => {
    window.localStorage.setItem('current_project', JSON.stringify({ id: 7 }));
    rememberSessionProjectRef('s1');
    expect(getSessionProjectRef('s1')).toEqual({ projectId: 7, backend: 'local' });
  });

  it('desk 企业源作用域 → backend remote + 匹配的 sourceId', () => {
    mocks.getActiveBackendScope.mockReturnValue({ kind: 'remote', baseUrl: 'https://src.example.com/', getToken: async () => '' });
    mocks.getRemoteSources.mockReturnValue([{ id: 'src-a', baseUrl: 'https://src.example.com' }]);
    rememberSessionProjectRef('s1');
    expect(getSessionProjectRef('s1')).toEqual({ projectId: undefined, backend: 'remote', sourceId: 'src-a' });
  });

  it('企业端电脑端项目（relay 激活）→ backend desktop + deviceId', () => {
    mocks.getActiveRelayScope.mockReturnValue({ deviceId: 'dev-1', deviceName: 'MacBook' });
    window.localStorage.setItem('current_project', JSON.stringify({ id: 0 }));
    rememberSessionProjectRef('s1');
    expect(getSessionProjectRef('s1')).toEqual({
      projectId: 0,
      backend: 'desktop',
      deviceId: 'dev-1',
      deviceName: 'MacBook',
    });
  });
});

describe('session-scope · 按会话解析请求作用域', () => {
  it('无记录返回 {}（沿用全局作用域）', () => {
    expect(sessionRequestScope('unknown')).toEqual({});
    expect(sessionRequestScope(undefined)).toEqual({});
  });

  it('desk 本地/企业会话：useScope 按引用解析，且 relayScope: null 防止误中继', () => {
    rememberSessionProjectRef('s1');
    const scoped = sessionRequestScope('s1');
    expect(scoped.useScope).toBe(LOCAL);
    expect(scoped.relayScope).toBeNull();
  });

  it('desk 多企业源会话：useScope 指向对应源，切到别的源后仍打对后端', () => {
    mocks.getActiveBackendScope.mockReturnValue({ kind: 'remote', baseUrl: 'https://src.example.com', getToken: async () => '' });
    mocks.getRemoteSources.mockReturnValue([{ id: 'src-a', baseUrl: 'https://src.example.com' }]);
    rememberSessionProjectRef('s1');
    // 之后切到企业源 B：全局作用域变了，但会话引用不变
    mocks.getActiveBackendScope.mockReturnValue({ kind: 'remote', baseUrl: 'https://src-b.example.com', getToken: async () => '' });
    const scoped = sessionRequestScope('s1');
    expect(mocks.resolveScopeForSourceRef).toHaveBeenCalledWith({ projectId: undefined, backend: 'remote', sourceId: 'src-a' });
    expect(scoped.relayScope).toBeNull();
  });

  it('企业端电脑端会话：relayScope 指向该设备（切到云项目后仍中继到电脑端）', () => {
    mocks.getActiveRelayScope.mockReturnValue({ deviceId: 'dev-1', deviceName: 'MacBook' });
    rememberSessionProjectRef('s1');
    // 切到云项目：全局 relay scope 清空
    mocks.getActiveRelayScope.mockReturnValue(null);
    expect(sessionRequestScope('s1')).toEqual({
      relayScope: { deviceId: 'dev-1', deviceName: 'MacBook' },
    });
  });

  it('引用的企业源已断开时返回 {}，不覆盖既有行为', () => {
    mocks.getActiveBackendScope.mockReturnValue({ kind: 'remote', baseUrl: 'https://src.example.com', getToken: async () => '' });
    mocks.getRemoteSources.mockReturnValue([{ id: 'src-a', baseUrl: 'https://src.example.com' }]);
    rememberSessionProjectRef('s1');
    mocks.resolveScopeForSourceRef.mockImplementation(() => {
      throw new Error('Source src-a is not connected');
    });
    expect(sessionRequestScope('s1')).toEqual({});
  });
});
