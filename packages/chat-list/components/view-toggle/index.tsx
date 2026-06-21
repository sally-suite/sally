import React from 'react';
import { LayoutList, GitFork } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import { cn } from 'chat-list/lib/utils';

export default function ViewToggle() {
  const { viewMode, setViewMode } = useChatState();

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
        <span className="hidden sm:inline">线性</span>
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
        <span className="hidden sm:inline">树形</span>
      </button>
    </div>
  );
}