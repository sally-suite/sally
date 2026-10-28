import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import {
  useDocumentWorkspaceChrome,
  useDocumentWorkspaceSidebarToggle,
} from 'chat-list/components/document-workspace-chrome/context';

/** Minimal top bar when chat is not mounted (gate / loading / read-only). */
export function DocumentWorkspaceGateHeader({ className }: { className?: string }) {
  const chrome = useDocumentWorkspaceChrome();
  const sidebarToggle = useDocumentWorkspaceSidebarToggle();

  if (!chrome) return null;

  return (
    <header
      className={cn(
        'flex-shrink-0 flex flex-row items-center gap-1 h-9 px-1 border-b border-gray-200 dark:border-slate-800 bg-white dark:bg-black',
        className,
      )}
    >
      <button
        type="button"
        className="shrink-0 p-1 rounded-md hover:bg-muted/80 text-foreground"
        onClick={chrome.onBack}
        title="返回项目聊天"
        aria-label="返回项目聊天"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <div className="flex-1 min-w-0" />
      {chrome.trailing && (
        <div className="flex flex-row items-center gap-1.5 shrink-0">{chrome.trailing}</div>
      )}
      {sidebarToggle}
    </header>
  );
}
