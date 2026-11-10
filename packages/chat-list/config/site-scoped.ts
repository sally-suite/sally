import { getActiveBackendScope } from 'chat-list/service/backend-scope';

/** API origin for the active project (empty = same-origin local desk). */
export function getScopedApiOrigin(): string {
  const scope = getActiveBackendScope();
  if (scope.baseUrl) return scope.baseUrl;
  if (typeof window !== 'undefined' && window.SERVER_URL && /^https?:\/\//i.test(window.SERVER_URL)) {
    return window.SERVER_URL.replace(/\/+$/, '');
  }
  return '';
}

export function getScopedMcpGatewayUrl(): string {
  const origin = getScopedApiOrigin();
  return origin ? `${origin}/api/mcp-gateway` : '/api/mcp-gateway';
}
