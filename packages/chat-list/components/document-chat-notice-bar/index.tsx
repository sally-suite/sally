import React, { useCallback, useState } from 'react';
import { X } from 'lucide-react';
import {
  dismissDocumentChatNotice,
  isDocumentChatNoticeDismissed,
} from 'chat-list/utils/document-chat-notice';
import { cn } from 'chat-list/lib/utils';

export type DocumentChatNoticeVariant = 'amber' | 'slate' | 'neutral';

const variantClass: Record<DocumentChatNoticeVariant, string> = {
  amber:
    'text-amber-700 dark:text-amber-200/90 bg-amber-50 dark:bg-amber-950/40 border-amber-200/60 dark:border-amber-900',
  slate:
    'text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50 border-slate-200/60 dark:border-slate-800',
  neutral:
    'text-muted-foreground bg-muted/40 border-border',
};

export interface DocumentChatNoticeBarProps {
  /** Stable id — same id stays hidden after dismiss (per browser). */
  noticeId: string;
  variant?: DocumentChatNoticeVariant;
  children: React.ReactNode;
  className?: string;
}

/**
 * Dismissible strip above document workspace chat. Use for collaboration hints and future notices.
 */
const DocumentChatNoticeBar: React.FC<DocumentChatNoticeBarProps> = ({
  noticeId,
  variant = 'neutral',
  children,
  className,
}) => {
  const [visible, setVisible] = useState(
    () => !isDocumentChatNoticeDismissed(noticeId),
  );

  const dismiss = useCallback(() => {
    dismissDocumentChatNotice(noticeId);
    setVisible(false);
  }, [noticeId]);

  if (!visible) {
    return null;
  }

  return (
    <div
      className={cn(
        'flex items-start gap-2 border-b px-3 py-2 shrink-0 text-[11px] leading-snug',
        variantClass[variant],
        className,
      )}
      role="status"
    >
      <div className="flex-1 min-w-0">{children}</div>
      <button
        type="button"
        onClick={dismiss}
        className="shrink-0 p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 text-current opacity-70 hover:opacity-100 transition-opacity"
        aria-label="关闭提示"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};

export default DocumentChatNoticeBar;
