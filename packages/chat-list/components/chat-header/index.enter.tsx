import React from 'react';
import useChatState from 'chat-list/hook/useChatState';
import { ChevronLeft, MessageSquarePlus } from 'lucide-react';
import SessionList from 'chat-list/components/session-list';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
import Tooltip from 'chat-list/components/tooltip';
import {
  useDocumentWorkspaceChrome,
  useDocumentWorkspaceSidebarToggle,
} from 'chat-list/components/document-workspace-chrome/context';
import { Button as UiButton } from 'chat-list/components/ui/button';
import BaseChatHeader from './index.tsx';

/**
 * Enterprise chat header: document workspace unified sidebar bar + default header elsewhere.
 *
 * Picked up when webpack `resolve.extensions` lists `.enter.tsx` before `.tsx`
 * (`import … from 'chat-list/components/chat-header'` → this file).
 */
export default function ChatHeaderEnter() {
  const docChrome = useDocumentWorkspaceChrome();
  const sidebarToggle = useDocumentWorkspaceSidebarToggle();
  const { newChat, messages } = useChatState();
  const { t } = useTranslation('base');

  if (docChrome) {
    return (
      <div
        className={cn(
          'w-full relative z-20 border-b border-gray-200 dark:border-slate-800 bg-white dark:bg-black',
        )}
      >
        <div className="flex flex-row items-center w-full px-1 overflow-hidden h-9 gap-0.5">
          <button
            type="button"
            className="shrink-0 p-1 rounded-md hover:bg-muted/80 text-foreground"
            onClick={docChrome.onBack}
            title="返回项目聊天"
            aria-label="返回项目聊天"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <SessionList />
          {messages.length > 0 && (
            <Tooltip tip={t('base:common.new_chat')}>
              <UiButton
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                onClick={newChat}
                aria-label={t('base:common.new_chat')}
              >
                <MessageSquarePlus className="h-4 w-4" />
              </UiButton>
            </Tooltip>
          )}
           <div className="flex-1 min-w-0" />
          {docChrome.trailing}
          {sidebarToggle}
        </div>
      </div>
    );
  }

  return <BaseChatHeader />;
}
