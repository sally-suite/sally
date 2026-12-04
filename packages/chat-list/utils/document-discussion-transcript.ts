import { IChatMessage } from 'chat-list/types/message';
import {
  getDocumentMessageAuthorDisplay,
  shortNameFromEmail,
} from 'chat-list/utils/document-message-author';
import {
  enumerateDocumentThreadShareTargets,
  normalizeDocumentThreadMessage,
} from 'chat-list/utils/document-thread-message';
import { shouldSyncDocumentThread } from 'chat-list/utils/document-collaboration';
import type { DocumentSessionContext } from 'chat-list/utils/document-session';

export type DocumentDiscussionRow = {
  seq?: number;
  message: IChatMessage;
  authorEmail?: string;
};

const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 100;

function coerceText(msg: IChatMessage): string {
  const t = typeof msg.text === 'string' ? msg.text : '';
  const c = typeof msg.content === 'string' ? msg.content : '';
  return (t || c || '').trim();
}

function formatTimestamp(ms?: number): string {
  if (!ms || !Number.isFinite(ms)) return '';
  try {
    return new Date(ms).toISOString().replace('T', ' ').slice(0, 16);
  } catch {
    return '';
  }
}

function formatDiscussionLine(msg: IChatMessage, seq?: number): string {
  const { label, isAssistant } = getDocumentMessageAuthorDisplay(msg);
  const author = isAssistant
    ? label || 'Assistant'
    : msg.documentAuthorEmail
      ? shortNameFromEmail(msg.documentAuthorEmail) || label
      : label || 'User';
  const text = coerceText(msg).replace(/\s+/g, ' ').trim();
  const prefix = seq != null ? `[${seq}] ` : '';
  const time = formatTimestamp(msg.createdAt);
  const timePart = time ? `${time} | ` : '';
  return `${prefix}${timePart}${author} | ${text}`;
}

export function collectShareableDiscussionMessages(
  messages: IChatMessage[],
  includeAssistant: boolean,
): IChatMessage[] {
  const shared = enumerateDocumentThreadShareTargets(messages, false);
  if (includeAssistant) return shared;
  return shared.filter((m) => m.role === 'user');
}

export function formatDocumentDiscussionTranscript(
  session: DocumentSessionContext,
  rows: DocumentDiscussionRow[],
  options: {
    limit: number;
    truncated?: boolean;
    oldestSeq?: number;
    format: 'plain' | 'structured';
  },
): string {
  const header = `[Document discussion — project ${session.projectId}, ${session.fileName || session.filePath}]`;
  const mode = session.chatMode === 'solo' ? 'solo (this tab only)' : 'room (shared thread)';
  const meta = `(chat mode: ${mode}, ${rows.length} message(s) shown${
    options.truncated ? ', truncated — increase limit or use since_seq' : ''
  })`;

  if (options.format === 'structured') {
    const payload = {
      projectId: session.projectId,
      filePath: session.filePath,
      chatMode: session.chatMode,
      truncated: !!options.truncated,
      oldestSeq: options.oldestSeq,
      messages: rows.map((r) => ({
        seq: r.seq,
        role: r.message.role,
        author: getDocumentMessageAuthorDisplay(r.message).label,
        text: coerceText(r.message),
        createdAt: r.message.createdAt,
      })),
    };
    return `${header}\n${meta}\n\n${JSON.stringify(payload, null, 2)}`;
  }

  const body =
    rows.length === 0
      ? '(no discussion messages)'
      : rows.map((r) => formatDiscussionLine(r.message, r.seq)).join('\n');
  return `${header}\n${meta}\n\n${body}`;
}

export async function loadDocumentDiscussionRows(args: {
  session: DocumentSessionContext;
  localMessages: IChatMessage[];
  fetchThreadRows: () => Promise<DocumentDiscussionRow[]>;
}): Promise<DocumentDiscussionRow[]> {
  const { session, localMessages, fetchThreadRows } = args;
  if (shouldSyncDocumentThread(session.chatMode)) {
    return fetchThreadRows();
  }
  const shareable = collectShareableDiscussionMessages(localMessages, true);
  return shareable.map((message, index) => ({
    seq: index + 1,
    message: normalizeDocumentThreadMessage(message),
  }));
}

export function sliceDiscussionRows(
  rows: DocumentDiscussionRow[],
  limit: number,
  sinceSeq: number,
): { rows: DocumentDiscussionRow[]; truncated: boolean; oldestSeq?: number } {
  const cappedLimit = Math.min(Math.max(1, limit || DEFAULT_LIMIT), MAX_LIMIT);
  let filtered = rows;
  if (sinceSeq > 0) {
    filtered = rows.filter((r) => (r.seq ?? 0) > sinceSeq);
  }
  const truncated = filtered.length > cappedLimit;
  const slice = truncated ? filtered.slice(-cappedLimit) : filtered;
  const oldestSeq = slice.length > 0 ? slice[0].seq : undefined;
  return { rows: slice, truncated, oldestSeq };
}

export { DEFAULT_LIMIT, MAX_LIMIT };
