/**
 * 会话级后端路由（设计文档 §5.5）。
 *
 * - 发起 run 时把「当前激活的项目作用域」记成可序列化的项目引用存到会话上
 *   （session-store.projectRefBySession，sessionStorage 持久化）；
 * - 之后 cancel / status / re-attach 等按会话 id 解析请求作用域：
 *   - desk：`useScope: resolveScopeForSourceRef(ref)`（按请求覆盖，不动全局作用域）；
 *   - 企业端：`relayScope: { deviceId }` 中继到电脑端；云项目会话显式 `relayScope: null`
 *     避免被当前激活的电脑端项目误中继。
 *
 * 这是唯一允许同时接触 backend-scope / relay-scope 与会话 store 的适配层。
 */
import type { RequestConfig } from 'chat-list/utils/request';
import { getSessionProjectRef, setSessionProjectRef } from 'chat-list/store/chat-core/session-store';
import type { SessionProjectRef } from 'chat-list/store/chat-core/types';
import {
  getActiveBackendScope,
  normalizeBaseUrl,
  resolveScopeForSourceRef,
} from 'chat-list/service/backend-scope';
import { getRemoteSources } from 'chat-list/local/remote';
import { getActiveRelayScope } from 'chat-list/service/relay-scope';

export type SessionRequestScope = Pick<RequestConfig, 'useScope' | 'relayScope'> & {
  useLocalScope?: boolean;
};

function readCurrentProject(): { id?: number } | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem('current_project');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** 发起 run 时调用：把当前激活的作用域固化为该会话的项目引用。 */
export function rememberSessionProjectRef(sessionId: string): void {
  if (!sessionId) return;
  try {
    const project = readCurrentProject();
    const relay = getActiveRelayScope();
    if (relay?.deviceId) {
      const ref: SessionProjectRef = {
        projectId: project?.id,
        backend: 'desktop',
        deviceId: relay.deviceId,
        deviceName: relay.deviceName,
      };
      setSessionProjectRef(sessionId, ref);
      return;
    }
    const scope = getActiveBackendScope();
    if (scope.kind === 'remote') {
      const base = normalizeBaseUrl(scope.baseUrl).toLowerCase();
      const source = getRemoteSources().find(
        (s) => normalizeBaseUrl(s.baseUrl).toLowerCase() === base,
      );
      const ref: SessionProjectRef = {
        projectId: project?.id,
        backend: 'remote',
        ...(source ? { sourceId: source.id } : {}),
      };
      setSessionProjectRef(sessionId, ref);
      return;
    }
    setSessionProjectRef(sessionId, { projectId: project?.id, backend: 'local' });
  } catch {
    /* 记录失败不阻塞请求：调用方会退回既有全局作用域行为 */
  }
}

/**
 * 解析该会话的请求作用域覆盖：
 * - 有记录：desk 走 useScope（按 source/本地解析）；企业端走 relayScope（电脑端→设备，云项目→null）；
 * - 无记录（旧会话 / 非 run 请求）：返回 {}，沿用全局作用域与既有本地标记。
 */
export function sessionRequestScope(sessionId?: string): SessionRequestScope {
  const ref = getSessionProjectRef(sessionId);
  if (!ref) return {};
  if (ref.backend === 'desktop' && ref.deviceId) {
    return { relayScope: { deviceId: ref.deviceId, deviceName: ref.deviceName || 'Desktop' } };
  }
  try {
    return { useScope: resolveScopeForSourceRef(ref), relayScope: null };
  } catch {
    // 引用的企业源已断开：不覆盖，沿用既有行为
    return {};
  }
}
