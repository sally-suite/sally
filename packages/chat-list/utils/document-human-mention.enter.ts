import { extractMentions } from 'chat-list/utils/common';
import { pluginMatchesMentionToken } from 'chat-list/utils/agent-mention';
import type { IChatPlugin } from 'chat-list/types/plugin';
import { shortNameFromEmail } from 'chat-list/utils/document-message-author';
import { messageAuthorEmail } from 'chat-list/utils/document-room-message-layout.enter';
import type { IChatMessage } from 'chat-list/types/message';

export type DocumentPresenceEditor = { email: string };

export function mentionHandleFromEmail(email: string): string {
  return shortNameFromEmail(email) || email.trim();
}

/** Build stable @ handles for roster (disambiguate duplicate local-parts). */
export function buildMentionHandlesForEditors(
  editors: DocumentPresenceEditor[],
): Map<string, string> {
  const emailToHandle = new Map<string, string>();
  const used = new Map<string, number>();
  for (const { email } of editors) {
    const base = mentionHandleFromEmail(email).toLowerCase();
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    const handle = n > 1 ? `${mentionHandleFromEmail(email)}(${n})` : mentionHandleFromEmail(email);
    emailToHandle.set(email.trim().toLowerCase(), handle);
  }
  return emailToHandle;
}

export function resolveEmailFromMentionToken(
  token: string,
  editors: DocumentPresenceEditor[],
): string | null {
  const t = token.trim().toLowerCase();
  if (!t) return null;
  const handles = buildMentionHandlesForEditors(editors);
  for (const { email } of editors) {
    const handle = handles.get(email.trim().toLowerCase());
    if (handle && handle.toLowerCase() === t) {
      return email.trim().toLowerCase();
    }
    if (mentionHandleFromEmail(email).toLowerCase() === t) {
      return email.trim().toLowerCase();
    }
  }
  return null;
}

export function parseHumanMentionEmailsFromText(
  text: string,
  editors: DocumentPresenceEditor[],
): string[] {
  const tokens = extractMentions(text);
  const out = new Set<string>();
  for (const tok of tokens) {
    const email = resolveEmailFromMentionToken(tok, editors);
    if (email) out.add(email);
  }
  return [...out];
}

export function messageMentionsUserEmail(
  msg: IChatMessage,
  userEmail: string,
  editors: DocumentPresenceEditor[],
): boolean {
  const me = userEmail.trim().toLowerCase();
  if (!me) return false;
  const listed = msg.documentMentionEmails || [];
  if (listed.some((e) => e.trim().toLowerCase() === me)) return true;
  const text = String(msg.content || msg.text || '');
  const emails = parseHumanMentionEmailsFromText(text, editors);
  return emails.some((e) => e === me);
}

/**
 * Classify @ mentions in an outbound room message:
 * - agentMentioned: any token matches a chat agent plugin (@Analyst / @Sally / legacy @action)
 * - humanEmails: tokens resolved to human collaborators via roster candidates
 */
export function classifyDocumentRoomMentions(
  text: string,
  options: {
    plugins?: { action?: string; name?: string }[] | null;
    editors?: DocumentPresenceEditor[] | null;
    offlineMembers?: DocumentPresenceEditor[] | null;
  },
): { agentMentioned: boolean; humanEmails: string[] } {
  const tokens = extractMentions(text);
  const agentMentioned = tokens.some((tok) =>
    (options.plugins || []).some((p) => pluginMatchesMentionToken(p as IChatPlugin, tok)),
  );
  const candidates = [
    ...(options.editors || []),
    ...(options.offlineMembers || []),
  ];
  return {
    agentMentioned,
    humanEmails: parseHumanMentionEmailsFromText(text, candidates),
  };
}

export function isRemoteRoomUserMessage(
  msg: IChatMessage,
  localBrowserSessionId: string,
  userEmail: string,
): boolean {
  if (msg.role !== 'user') return false;
  const me = userEmail.trim().toLowerCase();
  const author = messageAuthorEmail(msg);
  if (author && me && author === me) return false;
  const origin = msg.documentBrowserSessionId;
  if (origin) {
    return origin !== localBrowserSessionId;
  }
  if (author && me) return author !== me;
  return true;
}

export function shouldCountRoomUnreadMessage(
  msg: IChatMessage,
  localBrowserSessionId: string,
  userEmail: string,
): boolean {
  if (msg.type === 'typing' || msg.type === 'tool' || msg.type === 'thinking') return false;
  if (msg.role !== 'user') return false;
  return isRemoteRoomUserMessage(msg, localBrowserSessionId, userEmail);
}
