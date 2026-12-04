import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import {
  useDocumentWorkspaceChrome,
  useDocumentWorkspaceSidebarToggle,
} from 'chat-list/components/document-workspace-chrome/context';
import {
  documentWorkspaceHeaderBackButtonClass,
  documentWorkspaceHeaderRowClass,
  documentWorkspaceHeaderShellClass,
} from 'chat-list/components/document-workspace-chrome/header-styles';

/** Shared document workspace top bar layout (gate + integrated chat header). */
export function DocumentWorkspaceHeaderBar({
  className,
  children,
}: {
  className?: string;
  /** History, new chat, etc. on the left after back */
  children?: React.ReactNode;
}) {
  const chrome = useDocumentWorkspaceChrome();
  const sidebarToggle = useDocumentWorkspaceSidebarToggle();

  if (!chrome) return null;

  return (
    <header className={cn(documentWorkspaceHeaderShellClass, className)}>
      <div className={documentWorkspaceHeaderRowClass}>
        <button
          type="button"
          className={documentWorkspaceHeaderBackButtonClass}
          onClick={chrome.onBack}
          title="返回项目聊天"
          aria-label="返回"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        {children}
        <div className="flex-1 min-w-0" />
        {chrome.shareControl}
        {chrome.modeSwitch ? (
          <div className="shrink-0 ml-0.5">{chrome.modeSwitch}</div>
        ) : null}
        {chrome.trailing ? (
          <div className="flex flex-row items-center gap-1.5 shrink-0">{chrome.trailing}</div>
        ) : null}
        {sidebarToggle}
      </div>
    </header>
  );
}
