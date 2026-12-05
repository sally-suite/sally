import React from 'react';
import { Share2 } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { documentWorkspaceHeaderIconButtonClass, documentWorkspaceHeaderIconClass } from 'chat-list/components/document-workspace-chrome/header-styles';

function formatCountBadge(count: number): string {
  if (count > 9) return '9+';
  return String(count);
}

export function DocumentWorkspaceShareButton({
  pendingCount,
  onClick,
  className,
}: {
  pendingCount: number;
  onClick: () => void;
  className?: string;
}) {
  const title =
    pendingCount > 0 ? `文档分享（${pendingCount} 条待审批）` : '文档分享';

  return (
    <button
      type="button"
      className={cn(documentWorkspaceHeaderIconButtonClass, 'relative', className)}
      title={title}
      aria-label="分享"
      onClick={onClick}
    >
      <Share2 className={documentWorkspaceHeaderIconClass} />
      {pendingCount > 0 && (
        <span
          className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-orange-500 text-[9px] text-white flex items-center justify-center font-semibold leading-none"
          aria-hidden
        >
          {formatCountBadge(pendingCount)}
        </span>
      )}
    </button>
  );
}
