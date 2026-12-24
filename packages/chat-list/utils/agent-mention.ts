import type { IChatPlugin } from 'chat-list/types/plugin';
import { extractMentions } from 'chat-list/utils/common';
import { getDocumentSession } from 'chat-list/utils/document-session';
import type { IChatMessage } from 'chat-list/types/message';
import { DOCUMENT_AGENT_ACTION } from 'chat-list/plugins/document-agent/constants';

const GENERIC_DOCUMENT_AGENT_HANDLE = 'Assistant';

/** Full @mention string for UI / composer (no leading context). */
export function formatAgentMention(handle: string): string {
  const token = handle.trim();
  return token ? `@${token}` : '@';
}

/**
 * Token typed after `@` in the composer. Uses admin display name (spaces removed);
 * falls back to `action` when name is empty.
 */
export function getPluginMentionHandle(plugin: IChatPlugin): string {
  const name = (plugin.name || '').trim();
  if (name.length > 0) {
    const compact = name.replace(/\s+/g, '');
    if (compact.length > 0) return compact;
  }

  const session = getDocumentSession();
  if (session?.agentMentionHandle?.trim()) {
    return session.agentMentionHandle.trim();
  }
  if (session?.agentDisplayName?.trim()) {
    return session.agentDisplayName.replace(/\s+/g, '');
  }

  const action = (plugin.action || '').trim();
  if (
    action &&
    normalizeMentionToken(action) !== normalizeMentionToken(DOCUMENT_AGENT_ACTION)
  ) {
    return action;
  }

  return GENERIC_DOCUMENT_AGENT_HANDLE;
}

export function formatAgentMentionForPlugin(plugin: IChatPlugin): string {
  return formatAgentMention(getPluginMentionHandle(plugin));
}

export function normalizeMentionToken(token: string): string {
  return token.trim().toLowerCase();
}

/** Whether `token` from extractMentions refers to this plugin (@name or legacy @action). */
export function pluginMatchesMentionToken(plugin: IChatPlugin, token: string): boolean {
  const t = normalizeMentionToken(token);
  if (!t) return false;

  const action = normalizeMentionToken(plugin.action || '');
  if (action && t === action) return true;

  const handle = normalizeMentionToken(getPluginMentionHandle(plugin));
  if (handle && t === handle) return true;

  return false;
}

export function findPluginByMentionToken(
  plugins: IChatPlugin[] | undefined | null,
  token: string,
): IChatPlugin | null {
  if (!Array.isArray(plugins) || !token) return null;
  const matches = plugins.filter((p) => pluginMatchesMentionToken(p, token));
  if (matches.length === 1) return matches[0];
  return null;
}

export function getMentionableAgents(plugins: IChatPlugin[] | undefined | null): IChatPlugin[] {
  if (!Array.isArray(plugins)) return [];
  return plugins.filter((p) => typeof p.action === 'string' && p.action.trim().length > 0);
}

export function filterAgentsByQuery(plugins: IChatPlugin[], query: string): IChatPlugin[] {
  const list = getMentionableAgents(plugins);
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter((p) => {
    const action = p.action.toLowerCase();
    const name = (p.name || '').toLowerCase();
    const handle = getPluginMentionHandle(p).toLowerCase();
    return (
      action.startsWith(q) ||
      handle.startsWith(q) ||
      name.startsWith(q) ||
      name.includes(q)
    );
  });
}

export function getPrimaryAgentPlugin(plugins: IChatPlugin[] | undefined | null): IChatPlugin | null {
  const list = getMentionableAgents(plugins);
  return list[0] ?? null;
}

/** User message @-mentions this plugin (text or message.mentions). */
export function messageMentionsPlugin(message: IChatMessage, plugin: IChatPlugin): boolean {
  const text = String(message.content || message.text || '');
  const fromText = extractMentions(text);
  if (fromText.some((tok) => pluginMatchesMentionToken(plugin, tok))) {
    return true;
  }
  const fromBus = message.mentions || [];
  return fromBus.some((m) => pluginMatchesMentionToken(plugin, m));
}

/** localStorage key caching the last successfully resolved agent mention label. */
const AGENT_MENTION_CACHE_KEY = 'sally_doc_agent_mention_label';

/** Read the cached label (may be ''); used as a sync fallback before the
 *  override request resolves or when it fails. */
function getCachedAgentMentionLabel(): string {
  try {
    return (localStorage.getItem(AGENT_MENTION_CACHE_KEY) || '').trim();
  } catch {
    return '';
  }
}

/** Persist the resolved label so first paints (chat gate / roster) can use it. */
export function cacheAgentMentionLabel(label: string): void {
  const value = (label || '').trim();
  if (!value || value === '@') return;
  try {
    localStorage.setItem(AGENT_MENTION_CACHE_KEY, value);
  } catch {
    // storage unavailable → skip
  }
}

/** @mention shown in document workspace static copy. */
export function documentAgentMentionLabel(): string {
  const session = getDocumentSession();
  if (session?.agentMentionHandle?.trim()) {
    return formatAgentMention(session.agentMentionHandle);
  }
  if (session?.agentDisplayName?.trim()) {
    return formatAgentMention(session.agentDisplayName.replace(/\s+/g, ''));
  }
  const cached = getCachedAgentMentionLabel();
  if (cached) return cached;
  return formatAgentMention(GENERIC_DOCUMENT_AGENT_HANDLE);
}

/** Token after `@` for the configured document workspace agent (no `@`). */
export function documentAgentMentionHandle(): string {
  return documentAgentMentionLabel().replace(/^@/, '');
}

/** Rewrite legacy `@sally` in persisted copy to the current admin display handle. */
export function normalizeLegacyDocumentAgentMentions(text: string): string {
  if (!text || !getDocumentSession()) return text;
  const handle = documentAgentMentionHandle();
  if (!handle || normalizeMentionToken(handle) === normalizeMentionToken(DOCUMENT_AGENT_ACTION)) {
    return text;
  }
  return text.replace(
    new RegExp(`@${DOCUMENT_AGENT_ACTION}(?=\\s|$|[.,，。!?！？])`, 'gi'),
    `@${handle}`,
  );
}
