import { User } from 'lucide-react';
import { DOCUMENT_AGENT_DISPLAY_NAME } from 'chat-list/plugins/document-agent/constants';
import { IChatMessage, Sender } from 'chat-list/types/message';

export type MessageSenderHeaderProps = {
  icon: unknown;
  name?: string;
  /** Shown after name when different from display name (e.g. full email). */
  email?: string;
  align: 'left' | 'right';
};

type PluginSenderFallback = { icon?: unknown; name?: string } | null | undefined;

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

function isHiddenSenderMessage(msg: IChatMessage): boolean {
  return msg.type === 'typing' || msg.type === 'tool' || msg.type === 'thinking';
}

/** Single source for message list sender row (icon + name + align). */
export function resolveMessageSenderHeader(
  msg: IChatMessage,
  plugin: PluginSenderFallback,
): MessageSenderHeaderProps | null {
  if (isHiddenSenderMessage(msg)) {
    return null;
  }

  const { label, email, isAssistant } = getDocumentMessageAuthorDisplay(msg);

  if (isAssistant) {
    const icon = msg.from?.icon ?? plugin?.icon;
    if (!icon) {
      return null;
    }
    return {
      icon,
      name: msg.from?.name || plugin?.name || label,
      align: 'left',
    };
  }

  return {
    icon: msg.from?.icon ?? User,
    name: label,
    email: email && email !== label ? email : undefined,
    align: 'right',
  };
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
