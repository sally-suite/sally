import api from '@api/index';
import { ChatState, ITool } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { getDocumentSession } from 'chat-list/utils/document-session';
import {
  DEFAULT_LIMIT,
  type DocumentDiscussionRow,
  formatDocumentDiscussionTranscript,
  loadDocumentDiscussionRows,
  sliceDiscussionRows,
} from 'chat-list/utils/document-discussion-transcript';
import {
  normalizeDocumentThreadMessage,
} from 'chat-list/utils/document-thread-message';

type Args = {
  limit?: number;
  since_seq?: number;
  include_assistant?: boolean;
  format?: 'plain' | 'structured';
  context: ChatState;
};

async function fetchRoomThreadRows(session: NonNullable<ReturnType<typeof getDocumentSession>>): Promise<DocumentDiscussionRow[]> {
  const res = (await api.documentThreadMessages({
    projectId: session.projectId,
    filePath: session.filePath,
    sinceSeq: 0,
    ...(session.shareToken ? { shareToken: session.shareToken } : {}),
  })) as {
    messages?: {
      message?: IChatMessage;
      seq?: number;
      authorEmail?: string;
    }[];
  };
  const rows = [...(res?.messages || [])].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
  const out: DocumentDiscussionRow[] = [];
  for (const row of rows) {
    const raw = row.message as IChatMessage;
    if (!raw) continue;
    const msg = normalizeDocumentThreadMessage(raw);
    const text =
      typeof msg.text === 'string'
        ? msg.text
        : typeof msg.content === 'string'
          ? msg.content
          : '';
    if (!text.trim() && msg.role === 'user') continue;
    out.push({
      seq: row.seq,
      message: msg,
      authorEmail: row.authorEmail,
    });
  }
  return out;
}

export const func = async ({
  limit = DEFAULT_LIMIT,
  since_seq = 0,
  include_assistant = true,
  format = 'plain',
  context,
}: Args): Promise<string> => {
  const session = getDocumentSession();
  if (!session) {
    return 'No active document workspace session. This tool only works on the document edit page chat.';
  }

  let rows = await loadDocumentDiscussionRows({
    session,
    localMessages: context.messages || [],
    fetchThreadRows: () => fetchRoomThreadRows(session),
  });

  if (!include_assistant) {
    rows = rows.filter((r) => r.message.role === 'user');
  }

  const { rows: sliced, truncated, oldestSeq } = sliceDiscussionRows(
    rows,
    limit,
    since_seq ?? 0,
  );

  return formatDocumentDiscussionTranscript(session, sliced, {
    limit,
    truncated,
    oldestSeq,
    format: format === 'structured' ? 'structured' : 'plain',
  });
};

const getDocumentDiscussion: ITool = {
  type: 'function',
  name: 'get_document_discussion',
  formatDisplayName: () => 'Document discussion',
  description:
    'Fetch the chat transcript for the current document workspace (collaboration channel). Use when the user refers to prior discussion, meeting conclusions, or "what we talked about" before editing the document. Do not use when the user already gave explicit edit instructions with anchors. Room mode reads the shared server thread; solo mode reads messages visible on this tab only. Does not include tool/thinking traces.',
  parameters: {
    type: 'object',
    properties: {
      limit: {
        type: 'number',
        description: `Max messages to return (default ${DEFAULT_LIMIT}, max 100). Newest messages are kept when truncated.`,
      },
      since_seq: {
        type: 'number',
        description: 'Only messages with seq greater than this (room thread seq from server; solo uses local index).',
      },
      include_assistant: {
        type: 'boolean',
        description: 'Include shared assistant replies on the thread (default true). Set false for user-only discussion.',
      },
      format: {
        type: 'string',
        enum: ['plain', 'structured'],
        description: 'plain: human-readable lines; structured: JSON.',
      },
    },
    required: [],
  },
  func,
};

export default getDocumentDiscussion;
