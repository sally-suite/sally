import type { DocumentChatMode } from 'chat-list/utils/document-collaboration';

/**
 * Active document edit session (document workspace / OO plugin).
 * Used by document-agent plugins for injectContext and trigger rules.
 */

export interface DocumentSessionContext {
  projectId: number;
  filePath: string;
  fileName: string;
  /** Presence session id for this browser tab */
  browserSessionId: string;
  /** room = shared document thread; solo = local AI chat only */
  chatMode: DocumentChatMode;
  /** Document share link token (external guest flow) */
  shareToken?: string;
  canEdit?: boolean;
  canChat?: boolean;
  canAgent?: boolean;
  /** Cached online editor count from server presence (tabs/sessions, approximate) */
  onlineCount: number;
  /** Document lifecycle from presence API */
  presenceState?: 'IDLE' | 'ONLINE_EDITING';
  /** Set when another tab is running @docagent (SSE agent.start) */
  remoteAgentExecutorSessionId?: string | null;
}

let active: DocumentSessionContext | null = null;

export function setDocumentSession(ctx: DocumentSessionContext | null): void {
  active = ctx;
}

export function patchDocumentSession(patch: Partial<DocumentSessionContext>): void {
  if (!active) return;
  active = { ...active, ...patch };
}

export function getDocumentSession(): DocumentSessionContext | null {
  return active;
}
