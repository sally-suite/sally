import React from 'react';
import { LayoutList, GitFork, MessageSquarePlus, ScrollText } from 'lucide-react';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { cn } from 'chat-list/lib/utils';
import { useNavigate } from 'react-router-dom';

export default function ViewToggle() {
  const viewMode = useSessionStore((s) => s.viewMode);
  const setViewMode = useSessionStore((s) => s.setViewMode);
  const newChat = chatActions.newChat;
  const navigate = useNavigate();

  const handleNewSession = () => {
    newChat?.();
  };

  const modes = [
    { id: 'linear', icon: LayoutList, title: '线性视图' },
    { id: 'tree', icon: GitFork, title: '树形视图' },
    // { id: 'trace', icon: ScrollText, title: 'Trace view' },
  ] as const;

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
        title="新会话"
      >
        <MessageSquarePlus size={13} />
      </button>
    </div>
  );
}
