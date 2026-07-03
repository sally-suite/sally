import React from 'react';
import { LayoutList, GitFork, MessageSquarePlus } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import { cn } from 'chat-list/lib/utils';
import { useNavigate } from 'react-router-dom';

export default function ViewToggle() {
  const { viewMode, setViewMode, newChat } = useChatState();
  const navigate = useNavigate();

  const handleNewSession = () => {
    newChat?.();
    navigate('/');
  };

  return (
    <div className="flex items-center gap-0.5 rounded-lg border border-gray-200 dark:border-slate-700 p-0.5">
      <button
        onClick={() => setViewMode?.('linear')}
        className={cn(
          'flex items-center gap-1 px-2 py-1 rounded-md text-xs transition-colors',
          viewMode === 'linear' || !viewMode
            ? 'bg-white dark:bg-slate-800 shadow-sm text-gray-800 dark:text-slate-100'
            : 'text-gray-400 hover:text-gray-600 dark:hover:text-slate-300'
        )}
        title="线性视图"
      >
        <LayoutList size={13} />
      </button>
      <button
        onClick={() => setViewMode?.('tree')}
        className={cn(
          'flex items-center gap-1 px-2 py-1 rounded-md text-xs transition-colors',
          viewMode === 'tree'
            ? 'bg-white dark:bg-slate-800 shadow-sm text-gray-800 dark:text-slate-100'
            : 'text-gray-400 hover:text-gray-600 dark:hover:text-slate-300'
        )}
        title="树形视图"
      >
        <GitFork size={13} />
      </button>
      <div className="w-px h-4 bg-gray-300 dark:bg-slate-600 mx-0.5" />
      <button
        onClick={handleNewSession}
        className={cn(
          'flex items-center gap-1 px-2 py-1 rounded-md text-xs transition-colors',
          'text-gray-400 hover:text-gray-600 dark:hover:text-slate-300'
        )}
        title="新会话"
      >
        <MessageSquarePlus size={13} />
      </button>
    </div>
  );
}
