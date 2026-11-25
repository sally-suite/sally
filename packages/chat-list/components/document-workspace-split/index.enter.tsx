import React from 'react';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { documentWorkspaceHeaderIconButtonClass, documentWorkspaceHeaderIconClass } from 'chat-list/components/document-workspace-chrome/header-styles';
import {
  DOCUMENT_WORKSPACE_SIDEBAR_RAIL_WIDTH,
  useDocumentWorkspaceSidebar,
} from 'chat-list/hook/useDocumentWorkspaceSidebar';
import { ColResizeDragShield } from 'chat-list/components/col-resize-drag-shield';
import { useTranslation } from 'react-i18next';
import { DocumentWorkspaceSidebarToggleProvider } from 'chat-list/components/document-workspace-chrome/context';

interface DocumentWorkspaceSplitLayoutProps {
  permissionNotice?: string | null;
  editor: React.ReactNode;
  renderSidebarHeader: (sidebarToggle: React.ReactNode) => React.ReactNode | null;
  sidebar: React.ReactNode;
  /** 折叠为窄条时，在展开按钮下方渲染的扩展区（如图标入口） */
  renderCollapsedRail?: () => React.ReactNode;
  footer?: React.ReactNode;
  /** 为 true 时完全不渲染右侧侧边栏（编辑器撑满，如企业版 DS 仅用内部插件） */
  hideSidebar?: boolean;
}

export function DocumentWorkspaceSidebarToggle({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const Icon = collapsed ? PanelRightOpen : PanelRightClose;
  const { t } = useTranslation('base');
  const title = collapsed ? t('enterprise.expand_chat') : t('enterprise.collapse_chat');

  return (
    <button
      type="button"
      className={documentWorkspaceHeaderIconButtonClass}
      title={title}
      aria-label={title}
      onClick={onToggle}
    >
      <Icon className={documentWorkspaceHeaderIconClass} />
    </button>
  );
}

const DocumentWorkspaceSplitLayout: React.FC<DocumentWorkspaceSplitLayoutProps> = ({
  permissionNotice,
  editor,
  renderSidebarHeader,
  sidebar,
  renderCollapsedRail,
  footer,
  hideSidebar = false,
}) => {
  const {
    sidebarWidth,
    sidebarCollapsed,
    isDragging,
    toggleCollapsed,
    handleResizePointerDown,
  } = useDocumentWorkspaceSidebar();

  const sidebarToggle = (
    <DocumentWorkspaceSidebarToggle collapsed={sidebarCollapsed} onToggle={toggleCollapsed} />
  );

  const panelWidth = sidebarCollapsed
    ? DOCUMENT_WORKSPACE_SIDEBAR_RAIL_WIDTH
    : sidebarWidth;

  if (hideSidebar) {
    return (
      <div className="h-screen w-screen flex flex-col bg-white dark:bg-black overflow-hidden">
        <ColResizeDragShield active={false} />
        {permissionNotice && (
          <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 px-4 py-2 border-b border-amber-200/60 dark:border-amber-900 shrink-0">
            {permissionNotice}
          </p>
        )}
        <div className="flex-1 min-h-0">{editor}</div>
        {footer}
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-white dark:bg-black overflow-hidden">
      <ColResizeDragShield active={isDragging} />
      {permissionNotice && (
        <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 px-4 py-2 border-b border-amber-200/60 dark:border-amber-900 shrink-0">
          {permissionNotice}
        </p>
      )}
      <div className="flex-1 min-h-0 flex flex-row">
        <div className="flex-1 min-w-0 h-full border-r border-gray-200 dark:border-slate-800">
          {editor}
        </div>
        <div
          className={cn(
            'h-full flex flex-col min-h-0 shrink-0 relative border-l border-gray-200 dark:border-slate-800 bg-white dark:bg-black',
            !isDragging && 'transition-[width] duration-200',
          )}
          style={{ width: `${panelWidth}px` }}
        >
          {!sidebarCollapsed && (
            <div
              role="separator"
              aria-orientation="vertical"
              onPointerDown={handleResizePointerDown}
              className="absolute top-0 -left-[4px] w-1.5 h-full cursor-col-resize hover:bg-primary/40 active:bg-primary transition-colors z-30 touch-none"
            />
          )}
          {sidebarCollapsed ? (
            <div
              className="flex flex-col items-center py-2 gap-1 min-h-0 flex-1 overflow-y-auto"
              style={{ width: DOCUMENT_WORKSPACE_SIDEBAR_RAIL_WIDTH }}
            >
              {sidebarToggle}
              {renderCollapsedRail?.()}
            </div>
          ) : (
            <DocumentWorkspaceSidebarToggleProvider toggle={sidebarToggle}>
              {renderSidebarHeader(sidebarToggle)}
              <div className="flex flex-col flex-1 min-h-0 overflow-hidden">{sidebar}</div>
            </DocumentWorkspaceSidebarToggleProvider>
          )}
        </div>
      </div>
      {footer}
    </div>
  );
};

export { useDocumentWorkspaceSidebar };
export default DocumentWorkspaceSplitLayout;
