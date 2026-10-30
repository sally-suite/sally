import {
  documentAgentMentionLabel,
  formatAgentMention,
  getPluginMentionHandle,
} from 'chat-list/utils/agent-mention';
import { getDocumentSession } from 'chat-list/utils/document-session';
import type { IChatPlugin } from 'chat-list/types/plugin';

const GENERIC_ASSISTANT_HANDLE = 'Assistant';

/** @handle token (no @) for the document workspace agent in UI. */
export function documentWorkspaceAgentMentionHandle(
  primaryPlugin?: IChatPlugin | null,
): string {
  const session = getDocumentSession();
  if (session?.agentMentionHandle?.trim()) {
    return session.agentMentionHandle.trim();
  }
  if (session?.agentDisplayName?.trim()) {
    return session.agentDisplayName.replace(/\s+/g, '');
  }
  if (primaryPlugin) {
    return getPluginMentionHandle(primaryPlugin);
  }
  return GENERIC_ASSISTANT_HANDLE;
}

/** Full @label for copy / notices / roster. */
export function documentWorkspaceAgentMentionLabel(
  primaryPlugin?: IChatPlugin | null,
): string {
  const session = getDocumentSession();
  if (session?.agentMentionHandle?.trim() || session?.agentDisplayName?.trim()) {
    return documentAgentMentionLabel();
  }
  if (primaryPlugin) {
    return formatAgentMention(getPluginMentionHandle(primaryPlugin));
  }
  return formatAgentMention(GENERIC_ASSISTANT_HANDLE);
}
