import {
  documentAgentMentionLabel,
  formatAgentMention,
  getPluginMentionHandle,
} from 'chat-list/utils/agent-mention';
import { getDocumentSession } from 'chat-list/utils/document-session';
import type { IChatPlugin } from 'chat-list/types/plugin';

/**
 * @handle token (no @) for the document workspace agent in UI.
 *
 * Priority: the explicitly passed plugin (the current, admin-overridden
 * instance) FIRST, then the document session, then the cached label, then the
 * generic default. Session-before-plugin caused a self-feedback loop: the
 * session was written on first render (before overrides loaded) with the
 * built-in 'Assistant' handle, and every later read returned that stale value.
 */
export function documentWorkspaceAgentMentionHandle(
  primaryPlugin?: IChatPlugin | null,
): string {
  if (primaryPlugin) {
    return getPluginMentionHandle(primaryPlugin);
  }
  const session = getDocumentSession();
  if (session?.agentMentionHandle?.trim()) {
    return session.agentMentionHandle.trim();
  }
  if (session?.agentDisplayName?.trim()) {
    return session.agentDisplayName.replace(/\s+/g, '');
  }
  return documentAgentMentionLabel().replace(/^@/, '');
}

/** Full @label for copy / notices / roster. */
export function documentWorkspaceAgentMentionLabel(
  primaryPlugin?: IChatPlugin | null,
): string {
  if (primaryPlugin) {
    return formatAgentMention(getPluginMentionHandle(primaryPlugin));
  }
  const session = getDocumentSession();
  if (session?.agentMentionHandle?.trim() || session?.agentDisplayName?.trim()) {
    return documentAgentMentionLabel();
  }
  return documentAgentMentionLabel();
}
