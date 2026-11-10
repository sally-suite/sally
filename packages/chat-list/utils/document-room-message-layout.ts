import type { IChatMessage } from 'chat-list/types/message';

function normalizeEmail(email: string | undefined): string {
  return (email || '').trim().toLowerCase();
}

export function messageAuthorEmail(msg: IChatMessage): string {
  return normalizeEmail(
    msg.documentAuthorEmail || msg.from?.email || (msg.from?.name?.includes('@') ? msg.from.name : ''),
  );
}

/** True if this user turn was sent by the logged-in account (any tab / session). */
export function isOwnDocumentRoomUserMessage(
  msg: IChatMessage,
  userEmail: string,
  localBrowserSessionId: string,
): boolean {
  if (msg.role !== 'user') return false;
  const me = normalizeEmail(userEmail);
  const author = messageAuthorEmail(msg);
  if (author && me && author === me) return true;
  const origin = msg.documentBrowserSessionId?.trim();
  if (origin && localBrowserSessionId) {
    return origin === localBrowserSessionId;
  }
  return msg.position === 'right';
}

/** Room multi-user: own user messages right, others left; assistants stay left. */
export function documentRoomMessagePosition(
  msg: IChatMessage,
  localBrowserSessionId: string,
  userEmail: string,
): 'left' | 'right' {
  if (msg.role !== 'user') return 'left';
  if (isOwnDocumentRoomUserMessage(msg, userEmail, localBrowserSessionId)) {
    return 'right';
  }
  return 'left';
}

export function withDocumentRoomMessageLayout(
  messages: IChatMessage[],
  enabled: boolean,
  localBrowserSessionId: string,
  userEmail: string,
): IChatMessage[] {
  if (!enabled || !localBrowserSessionId) return messages;
  return messages.map((m) => ({
    ...m,
    position: documentRoomMessagePosition(m, localBrowserSessionId, userEmail),
  }));
}
