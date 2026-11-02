import React, { useCallback, useContext, useState } from 'react';
import { cn } from 'chat-list/lib/utils';
import {
  buildMentionHandlesForEditors,
  mentionHandleFromEmail,
} from 'chat-list/utils/document-human-mention.enter';
import { useDocumentRoomCollab } from 'chat-list/components/document-room-collab/context.enter';
import type { IChatMessage } from 'chat-list/types/message';
import { getDocumentMessageAuthorDisplay } from 'chat-list/utils/document-message-author';
import { buildHtml, copyByClipboard, removeMentions } from 'chat-list/utils';
import { getDocumentSession } from 'chat-list/utils/document-session';
import { isOwnDocumentRoomUserMessage } from 'chat-list/utils/document-room-message-layout.enter';
import IconButton from 'chat-list/components/icon-button';
import { Check, Copy, Reply } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { UserContext } from 'chat-list/store/userContext';
import { normalizeLegacyDocumentAgentMentions } from 'chat-list/utils/agent-mention';

export function DocumentRoomMessageMeta({
  message,
  className,
}: {
  message: IChatMessage;
  className?: string;
}) {
  const collab = useDocumentRoomCollab();
  if (!collab?.enabled || message.role !== 'user') return null;

  const emails = message.documentMentionEmails || [];
  const editors = collab.editors;
  const handles = buildMentionHandlesForEditors(editors);

  if (emails.length === 0) return null;

  return (
    <div className={cn('flex max-w-full w-fit flex-wrap gap-1 mt-0.5 px-1', className)}>
      {emails.map((email) => (
        <span
          key={email}
          className="inline-flex rounded-full bg-primary/10 px-1.5 py-0 text-[10px] text-primary"
        >
          @{handles.get(email.trim().toLowerCase()) || mentionHandleFromEmail(email)}
        </span>
      ))}
    </div>
  );
}

export function DocumentRoomMessageActions({
  message,
}: {
  message: IChatMessage;
}) {
  const collab = useDocumentRoomCollab();
  const { user } = useContext(UserContext);
  const { t } = useTranslation('base');
  const [copyOk, setCopyOk] = useState(false);
  const session = getDocumentSession();

  const onCopy = useCallback(async () => {
    const raw = String(message.content || message.text || '');
    const result = removeMentions(raw);
    const html = await buildHtml(result);
    await copyByClipboard(result, html);
    setCopyOk(true);
    window.setTimeout(() => setCopyOk(false), 1000);
  }, [message.content, message.text]);

  if (!collab?.enabled || message.role !== 'user') return null;

  const own =
    session?.browserSessionId && user?.email
      ? isOwnDocumentRoomUserMessage(message, user.email, session.browserSessionId)
      : false;
  if (own) return null;

  const { label } = getDocumentMessageAuthorDisplay(message);
  const text = String(message.content || message.text || '').slice(0, 120);

  return (
    <div className="mt-1 flex flex-row items-center space-x-1 px-1 opacity-0 group-hover:opacity-100 transition-opacity">
      <IconButton
        title={t('enterprise.reply')}
        onClick={() =>
          collab.startReply({
            messageId: message._id,
            authorLabel: label,
            text,
          })
        }
        className="ml-0 h-6 w-auto px-1 sm:w-auto"
        icon={Reply}
      />
      <IconButton
        title={t('common.copy')}
        onClick={onCopy}
        className="ml-0 h-6 w-auto px-1 sm:w-auto"
        icon={copyOk ? Check : Copy}
      />
    </div>
  );
}

export function documentRoomMessageRowClass(
  message: IChatMessage,
  collab: ReturnType<typeof useDocumentRoomCollab>,
): string {
  if (!collab?.enabled) return '';
  const unread = collab.isMessageUnread(message._id);
  const mention = collab.isMessageMentionForMe(message);
  return cn(
    mention && 'bg-primary/5 dark:bg-primary/10',
    mention && unread && 'border-l-2 border-l-primary pl-0.5',
    unread && !mention && 'border-l-2 border-l-muted-foreground/40 pl-0.5',
  );
}

/** Highlight @tokens in plain text for markdown-adjacent rendering. */
export function highlightDocumentMentionText(text: string): React.ReactNode {
  const normalized = normalizeLegacyDocumentAgentMentions(text);
  const parts = normalized.split(/(@[\w\u4e00-\u9fa5().-]+)/g);
  return parts.map((part, i) => {
    if (part.startsWith('@')) {
      return (
        <span key={i} className="font-medium text-primary">
          {part}
        </span>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}
