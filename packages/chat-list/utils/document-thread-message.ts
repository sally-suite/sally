import { thinkingPayloadFromMessage } from 'chat-list/components/structured-message-render';
import { IChatMessage } from 'chat-list/types/message';
import {
  assistantDocumentSender,
  senderFromAuthorEmail,
} from 'chat-list/utils/document-message-author';
function isDeserializedReactNode(value: unknown): boolean {
  if (value == null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return false;
  const o = value as Record<string, unknown>;
  if (typeof o.$$typeof === 'symbol' || typeof o.$$typeof === 'string') return true;
  return typeof o.type !== 'undefined' && Object.prototype.hasOwnProperty.call(o, 'props');
}

function coerceTextContent(msg: IChatMessage): string {
  if (typeof msg.text === 'string' && msg.text.trim()) return msg.text;
  if (typeof msg.content === 'string') return msg.content;
  const thinking = thinkingPayloadFromMessage(msg);
  if (thinking?.content.trim()) return thinking.content;
  return '';
}

function sharedMeta(msg: IChatMessage): Partial<IChatMessage> {
  const authorEmail = msg.documentAuthorEmail?.trim() || msg.from?.email?.trim();
  let from = msg.from?.name
    ? { name: msg.from.name, email: msg.from.email }
    : undefined;
  if (msg.role === 'assistant' || msg.role === 'system') {
    from = assistantDocumentSender();
  } else if (authorEmail) {
    from = senderFromAuthorEmail(authorEmail);
  }
  return {
    _id: msg._id,
    role: msg.role,
    position: msg.position,
    createdAt: msg.createdAt,
    hasTime: msg.hasTime,
    mentions: msg.mentions,
    from,
    documentAuthorEmail: authorEmail || undefined,
    documentBrowserSessionId: msg.documentBrowserSessionId,
    documentMentionEmails: msg.documentMentionEmails,
    documentReplyToMessageId: msg.documentReplyToMessageId,
    documentQuotePreview: msg.documentQuotePreview,
  };
}

/** Tool / thinking UI stays on the executor tab only — never broadcast on document thread. */
function isLocalOnlyAgentUiMessage(msg: IChatMessage): boolean {
  if (msg.type === 'tool') return true;
  if (msg.type === 'thinking') return true;
  if (thinkingPayloadFromMessage(msg)) return true;
  return false;
}

/**
 * Strip non-JSON-safe UI payloads before persisting / broadcasting document thread messages.
 * Shared thread: user text + final assistant text per turn (see enumerateDocumentThreadShareTargets).
 */
export function sanitizeMessageForDocumentThread(msg: IChatMessage): IChatMessage | null {
  if (!msg._id || msg.type === 'typing' || msg._id === '_TYPING_') return null;
  if (isLocalOnlyAgentUiMessage(msg)) return null;

  const shared = sharedMeta(msg);

  if (msg.type === 'progress') {
    return null;
  }

  if (msg.type === 'card') {
    const text = coerceTextContent(msg);
    if (!text.trim()) return null;
    return { ...shared, type: 'text', content: text, text } as IChatMessage;
  }

  if (msg.type === 'file' || msg.type === 'parts') {
    const text = coerceTextContent(msg);
    return {
      ...shared,
      type: 'text',
      content: text || '(attachment)',
      text: text || '(attachment)',
    } as IChatMessage;
  }

  const text = coerceTextContent(msg);
  if (msg.role === 'user' && !text.trim()) return null;
  if (msg.role === 'assistant' && !text.trim() && msg.type !== 'tool') {
    return null;
  }

  return { ...shared, type: 'text', content: text, text } as IChatMessage;
}

/**
 * Repair messages loaded from DB / SSE (may contain serialized React element trees).
 */
export function normalizeDocumentThreadMessage(msg: IChatMessage): IChatMessage {
  const thinking = thinkingPayloadFromMessage(msg);
  if (thinking) {
    return {
      ...msg,
      type: 'thinking',
      thinking: { ...thinking },
      content: thinking.content,
      text: thinking.content,
      card: undefined,
    };
  }

  const next = { ...msg };

  if (next.type === 'tool') {
    if (isDeserializedReactNode(next.content)) {
      next.content = '';
    }
    if (isDeserializedReactNode(next.card)) {
      delete next.card;
    }
    return next;
  }

  if (
    isDeserializedReactNode(next.content) ||
    isDeserializedReactNode(next.card) ||
    next.type === 'card'
  ) {
    const text = coerceTextContent(next) || (next.role === 'user' ? '' : '…');
    return {
      ...next,
      type: 'text',
      content: text,
      text,
      card: undefined,
    };
  }

  if (typeof next.content !== 'string' && next.content != null) {
    const text = coerceTextContent(next);
    next.type = 'text';
    next.content = text;
    next.text = text;
    delete next.card;
  }

  if (next.files?.length) {
    const text = coerceTextContent(next) || '(attachment)';
    next.type = 'text';
    next.content = text;
    next.text = text;
    next.files = undefined;
  }

  return next;
}

/** Stable JSON fingerprint for debounced upsert sync. */
export function documentThreadMessageFingerprint(msg: IChatMessage): string {
  const sanitized = sanitizeMessageForDocumentThread(msg);
  if (!sanitized) return '';
  return JSON.stringify(sanitized);
}

/**
 * Messages to replicate to other editors: every user turn + only the last assistant
 * text reply after each user (no tools/thinking). While `agentTyping`, the open
 * turn's assistant reply is held back until the run finishes.
 */
export function enumerateDocumentThreadShareTargets(
  messages: IChatMessage[],
  agentTyping: boolean,
): IChatMessage[] {
  const out: IChatMessage[] = [];
  let i = 0;
  while (i < messages.length) {
    const msg = messages[i];
    if (msg.role !== 'user') {
      i += 1;
      continue;
    }
    if (sanitizeMessageForDocumentThread(msg)) {
      out.push(msg);
    }
    i += 1;
    let lastAssistant: IChatMessage | null = null;
    while (i < messages.length && messages[i].role !== 'user') {
      const candidate = messages[i];
      if (sanitizeMessageForDocumentThread(candidate)) {
        lastAssistant = candidate;
      }
      i += 1;
    }
    const isOpenTurn = i >= messages.length;
    if (lastAssistant && (!agentTyping || !isOpenTurn)) {
      out.push(lastAssistant);
    }
  }
  return out;
}
