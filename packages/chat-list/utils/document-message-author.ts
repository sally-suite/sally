import { DOCUMENT_AGENT_DISPLAY_NAME } from 'chat-list/plugins/document-agent/constants';
import { IChatMessage, Sender } from 'chat-list/types/message';

export function shortNameFromEmail(email: string): string {
  const trimmed = email.trim();
  if (!trimmed) return '';
  const at = trimmed.indexOf('@');
  return at > 0 ? trimmed.slice(0, at) : trimmed;
}

export function senderFromAuthorEmail(email: string): Sender {
  return {
    name: shortNameFromEmail(email) || email,
    email: email.trim(),
  };
}

export function assistantDocumentSender(): Sender {
  return { name: DOCUMENT_AGENT_DISPLAY_NAME };
}

/** Display label + optional full email for document workspace multi-user chat. */
export function getDocumentMessageAuthorDisplay(msg: IChatMessage): {
  label: string;
  email?: string;
  isAssistant: boolean;
} {
  if (msg.role === 'assistant' || msg.role === 'system') {
    const name = msg.from?.name || DOCUMENT_AGENT_DISPLAY_NAME;
    return { label: name, isAssistant: true };
  }
  const email =
    msg.documentAuthorEmail?.trim() ||
    msg.from?.email?.trim() ||
    (msg.from?.name?.includes('@') ? msg.from.name : '');
  const label =
    (email ? shortNameFromEmail(email) || email : '') ||
    msg.from?.name?.trim() ||
    'User';
  return { label, email: email || undefined, isAssistant: false };
}

export function applyDocumentThreadAuthor(
  msg: IChatMessage,
  authorEmail: string | undefined,
  browserSessionId: string,
): IChatMessage {
  const next: IChatMessage = {
    ...msg,
    documentBrowserSessionId: browserSessionId,
  };
  if (msg.role === 'assistant' || msg.role === 'system') {
    next.from = assistantDocumentSender();
    return next;
  }
  const emailToUse = msg.documentAuthorEmail?.trim() || authorEmail?.trim();
  if (emailToUse) {
    next.documentAuthorEmail = emailToUse;
    next.from = senderFromAuthorEmail(emailToUse);
  }
  return next;
}

/** Only messages composed on this tab should be uploaded to the document thread. */
export function isLocalDocumentThreadMessage(
  msg: IChatMessage,
  localBrowserSessionId: string,
): boolean {
  const origin = msg.documentBrowserSessionId;
  if (origin) {
    return origin === localBrowserSessionId;
  }
  // Composed on this tab before session id is stamped (user on send; assistant from local agent).
  return msg.role === 'user' || msg.role === 'assistant';
}
