/**
 * Desk embedded Agent browser (Electron WebContentsView + local bridge).
 * Tools only work when the agent loop runs on the local desk Fastify process.
 */
import { getActiveBackendScope } from 'chat-list/service/backend-scope';

export const DESK_BROWSER_TOOL_NAMES = [
  'browser_navigate',
  'browser_snapshot',
  'browser_click',
  'browser_type',
  'browser_close',
] as const;

const LOCAL_DESK_RUN_PREFIX = 'sally-agent-loop-local-desk:';

export function hasDeskBrowserIpc(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean((window as { electronAPI?: { browser?: unknown } }).electronAPI?.browser)
  );
}

/** UI + tool pool: expose browser_* only when bridge can run locally. */
export function canRegisterDeskBrowserTools(): boolean {
  if (!hasDeskBrowserIpc()) return false;
  return getActiveBackendScope().kind === 'local';
}

export function markAgentLoopUsesLocalDesk(sessionId: string): void {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.setItem(`${LOCAL_DESK_RUN_PREFIX}${sessionId}`, '1');
}

export function agentLoopShouldUseLocalDesk(sessionId: string): boolean {
  if (typeof sessionStorage === 'undefined') return false;
  return sessionStorage.getItem(`${LOCAL_DESK_RUN_PREFIX}${sessionId}`) === '1';
}

export function clearAgentLoopLocalDeskMark(sessionId: string): void {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.removeItem(`${LOCAL_DESK_RUN_PREFIX}${sessionId}`);
}