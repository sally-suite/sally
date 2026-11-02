import type { IChatMessage } from 'chat-list/types/message';
import type { DocumentAgentImplicitIntent } from 'chat-list/utils/document-collaboration';
import { getDocumentSession } from 'chat-list/utils/document-session';
import { parseHumanMentionEmailsFromText } from 'chat-list/utils/document-human-mention.enter';
import type { DocumentPresenceEditor } from 'chat-list/utils/document-human-mention.enter';
import type { Sender } from 'chat-list/types/message';

type RoomCollabSlice = {
  enabled?: boolean;
  trackUnread?: boolean;
  editors: DocumentPresenceEditor[];
  /** Offline collaborators also resolvable for @ mention. */
  offlineMembers?: DocumentPresenceEditor[] | null;
  pendingReply?: { messageId: string; authorLabel: string; text: string } | null;
  clearReply?: () => void;
};

/** Stamp document workspace + Room fields on a user outbound message. */
export function enrichDocumentOutboundUserMessage(
  outgoing: IChatMessage,
  options: {
    userEmail?: string;
    userName?: string;
    roomCollab?: RoomCollabSlice | null;
    implicitIntent?: DocumentAgentImplicitIntent;
  },
): IChatMessage {
  const session = getDocumentSession();
  if (!session) {
    if (options.implicitIntent) {
      return { ...outgoing, documentAgentImplicitIntent: options.implicitIntent };
    }
    return outgoing;
  }

  const next: IChatMessage = { ...outgoing };
  next.documentBrowserSessionId = session.browserSessionId;
  if (options.userEmail) {
    next.documentAuthorEmail = options.userEmail;
    next.from = next.from ?? { name: options.userName || options.userEmail, email: options.userEmail };
  }
  if (options.implicitIntent) {
    next.documentAgentImplicitIntent = options.implicitIntent;
  }

  const collab = options.roomCollab;
  const content = String(next.content || next.text || '');
  if (collab?.trackUnread) {
    const candidates = [...(collab.editors || []), ...(collab.offlineMembers || [])];
    if (candidates.length > 0) {
      next.documentMentionEmails = parseHumanMentionEmailsFromText(content, candidates);
    }
  }

  const reply = collab?.pendingReply;
  if (reply && collab?.enabled) {
    next.documentReplyToMessageId = reply.messageId;
    next.documentQuotePreview = {
      authorLabel: reply.authorLabel,
      text: reply.text,
    };
    collab.clearReply?.();
  }

  return next;
}

export function documentUserSender(email: string, userName?: string): Sender {
  return { name: userName || email, email };
}
