import React from 'react';
import { chatActions } from 'chat-list/store/chat-adapter';
import { History, MessageSquarePlus } from 'lucide-react';
import SessionList from 'chat-list/components/session-list';
import { useTranslation } from 'react-i18next';
import Tooltip from 'chat-list/components/tooltip';
import { useDocumentWorkspaceChrome } from 'chat-list/components/document-workspace-chrome/context';
import { DocumentWorkspaceHeaderBar } from 'chat-list/components/document-workspace-chrome/header-bar';
import { documentWorkspaceHeaderIconButtonClass, documentWorkspaceHeaderIconClass } from 'chat-list/components/document-workspace-chrome/header-styles';
import BaseChatHeader from './index.tsx';

/** Enterprise document workspace sidebar header (back, history, new chat, mode switch via chrome). */
export default function ChatHeaderEnter() {
  const docChrome = useDocumentWorkspaceChrome();
  const newChat = chatActions.newChat;
  const { t } = useTranslation('base');

  if (docChrome) {
    const historyTrigger = (
      <Tooltip tip={t('base:common.chat_history', 'Chat History')}>
        <button
          type="button"
          className={documentWorkspaceHeaderIconButtonClass}
          aria-label={t('base:common.chat_history', 'Chat History')}
        >
          <History className={documentWorkspaceHeaderIconClass} />
        </button>
      </Tooltip>
    );

    return (
      <DocumentWorkspaceHeaderBar>
        <SessionList trigger={historyTrigger} />
        <Tooltip tip={t('base:common.new_chat')}>
          <button
            type="button"
            className={documentWorkspaceHeaderIconButtonClass}
            onClick={newChat}
            aria-label={t('base:common.new_chat')}
          >
            <MessageSquarePlus className={documentWorkspaceHeaderIconClass} />
          </button>
        </Tooltip>
      </DocumentWorkspaceHeaderBar>
    );
  }

  return <BaseChatHeader />;
}
