import React from 'react';
import { X } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';

export interface WorkbenchEditorTab {
  id: string;
  path: string;
  title: string;
}

interface WorkbenchTabBarProps {
  workspaceLabel: string;
  activeTabId: string;
  editorTabs: WorkbenchEditorTab[];
  onSelectWorkspace: () => void;
  onSelectEditor: (id: string) => void;
  onCloseEditor: (id: string) => void;
}

const WorkbenchTabBar: React.FC<WorkbenchTabBarProps> = ({
  workspaceLabel,
  activeTabId,
  editorTabs,
  onSelectWorkspace,
  onSelectEditor,
  onCloseEditor,
}) => {
  const isWorkspace = activeTabId === 'workspace';

  return (
    <div
      className="flex items-end gap-0.5 h-9 px-2 border-b border-gray-200 dark:border-border bg-gray-50 dark:bg-card shrink-0 overflow-x-auto"
      style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
    >
      <button
        type="button"
        onClick={onSelectWorkspace}
        className={cn(
          'px-3 py-1.5 text-xs font-medium rounded-t-md border border-b-0 max-w-[160px] truncate shrink-0',
          isWorkspace
            ? 'bg-white dark:bg-background border-gray-200 dark:border-border text-gray-900 dark:text-foreground'
            : 'bg-transparent border-transparent text-gray-500 hover:text-gray-800 dark:text-muted-foreground'
        )}
      >
        {workspaceLabel}
      </button>
      {editorTabs.map((tab) => {
        const active = activeTabId === tab.id;
        return (
          <div
            key={tab.id}
            className={cn(
              'flex items-center max-w-[200px] rounded-t-md border border-b-0 shrink-0',
              active
                ? 'bg-white dark:bg-background border-gray-200 dark:border-border'
                : 'bg-transparent border-transparent'
            )}
          >
            <button
              type="button"
              onClick={() => onSelectEditor(tab.id)}
              className={cn(
                'px-2 py-1.5 text-xs truncate max-w-[160px]',
                active ? 'text-gray-900 dark:text-foreground font-medium' : 'text-gray-500 dark:text-muted-foreground'
              )}
              title={tab.path}
            >
              {tab.title}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCloseEditor(tab.id);
              }}
              className="p-1 mr-0.5 rounded hover:bg-gray-200 dark:hover:bg-accent text-gray-400"
              title="关闭"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export default WorkbenchTabBar;
