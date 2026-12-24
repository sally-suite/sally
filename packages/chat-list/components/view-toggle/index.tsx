import React, { useMemo } from 'react';
import { LayoutList, GitFork, MessageSquarePlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { cn } from 'chat-list/lib/utils';
import { useNavigate } from 'react-router-dom';

export default function ViewToggle() {
  const { t } = useTranslation('base');
  const viewMode = useSessionStore((s) => s.viewMode);
  const setViewMode = useSessionStore((s) => s.setViewMode);
  const newChat = chatActions.newChat;
  const navigate = useNavigate();

  const handleNewSession = () => {
    newChat?.();
    navigate('/');
  };

  const modes = useMemo(
    () => [
      { id: 'linear' as const, icon: LayoutList, title: t('chat.viewToggle.linear') },
      { id: 'tree' as const, icon: GitFork, title: t('chat.viewToggle.tree') },
    ],
    [t],
  );

  return (
    <div className="flex items-center gap-0.5 rounded-lg border border-gray-200 dark:border-border p-0.5">
      {modes.map(({ id, icon: Icon, title }) => (
        <button
          key={id}
          onClick={() => setViewMode?.(id)}
          className={cn(
            'flex items-center gap-1 px-2 py-1 rounded-md text-xs transition-colors',
            viewMode === id
              ? 'bg-white dark:bg-secondary shadow-sm text-gray-800 dark:text-foreground'
              : 'text-gray-400 hover:text-gray-600 dark:hover:text-foreground'
          )}
          title={title}
        >
          <Icon size={13} />
        </button>
      ))}
      <div className="w-px h-4 bg-gray-300 dark:bg-muted mx-0.5" />
      <button
        onClick={handleNewSession}
        className={cn(
          'flex items-center gap-1 px-2 py-1 rounded-md text-xs transition-colors',
          'text-gray-400 hover:text-gray-600 dark:hover:text-foreground'
        )}
        title={t('chat.viewToggle.newChat')}
      >
        <MessageSquarePlus size={13} />
      </button>
    </div>
  );
}