import React, { useContext } from 'react';
import { Bot, User } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import {
  mentionHandleFromEmail,
  type DocumentPresenceEditor,
} from 'chat-list/utils/document-human-mention';
import { useDocumentRoomCollab } from 'chat-list/components/document-room-collab/context';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import {
  documentWorkspaceAgentMentionHandle,
  documentWorkspaceAgentMentionLabel,
} from 'chat-list/utils/document-agent-display';
import { UserContext } from 'chat-list/store/userContext';
import { useTranslation } from 'react-i18next';

export default function DocumentRoomRoster({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const collab = useDocumentRoomCollab();
  const { t } = useTranslation('base');
  const { user } = useContext(UserContext);
  // Current agent plugin from ChatContext — this is the admin-overridden
  // instance, same source the @ mention picker uses. Falls back to the
  // document session, then the generic default.
  const plugin = useAgentStore((s) => s.plugin);
  const agentHandle = documentWorkspaceAgentMentionHandle(plugin || null);
  const agentLabel = documentWorkspaceAgentMentionLabel(plugin || null);
  const me = user?.email?.trim().toLowerCase() || '';
  const editors = collab?.editors || [];

  const insertMention = (handle: string) => {
    collab?.queueComposerInsert(`@${handle} `);
    onOpenChange(false);
  };

  if (!open) return null;

  return (
    <>
      <button
        type="button"
        className="fixed inset-0 z-40 bg-black/20"
        aria-label={t('enterprise.close')}
        onClick={() => onOpenChange(false)}
      />
      <div
        className={cn(
          'fixed z-50 right-4 top-14 w-[min(280px,calc(100vw-2rem))] rounded-lg border border-border bg-popover shadow-lg',
          'max-h-[min(360px,50vh)] overflow-auto p-3 text-left',
        )}
        role="dialog"
        aria-label={t('enterprise.room_members')}
      >
        <div className="text-xs font-semibold text-foreground mb-2">{t('enterprise.online_collaborators')}</div>
        {editors.length === 0 ? (
          <p className="text-[11px] text-muted-foreground mb-3">
            {t('enterprise.only_you_hint')}
          </p>
        ) : (
          <ul className="space-y-1 mb-3">
            {editors.map((ed: DocumentPresenceEditor) => {
              const email = ed.email.trim().toLowerCase();
              const isMe = me && email === me;
              const handle = mentionHandleFromEmail(ed.email);
              return (
                <li key={email}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11px] hover:bg-muted/80"
                    onClick={() => insertMention(handle)}
                  >
                    <User className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate font-medium">
                      {handle}
                      {isMe ? t('enterprise.me') : ''}
                    </span>
                    <span className="ml-auto truncate text-[10px] text-muted-foreground max-w-[120px]">
                      {ed.email}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="text-xs font-semibold text-foreground mb-1">{t('enterprise.document_assistant')}</div>
        <button
          type="button"
          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11px] hover:bg-muted/80"
          onClick={() => insertMention(agentHandle)}
        >
          <Bot className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span>{agentLabel}</span>
          <span className="text-[10px] text-muted-foreground ml-1">{t('enterprise.doc_edit_mention_prefix')}</span>
        </button>
      </div>
    </>
  );
}
