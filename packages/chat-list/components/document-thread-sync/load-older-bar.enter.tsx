import React from 'react';
import { cn } from 'chat-list/lib/utils';
import { useDocumentThreadPaging } from 'chat-list/components/document-thread-sync/paging.enter';
import { useTranslation } from 'react-i18next';

export function DocumentThreadLoadOlderBar({ className }: { className?: string }) {
  const paging = useDocumentThreadPaging();
  const { t } = useTranslation('base');
  if (!paging?.hasMoreHistory) return null;

  return (
    <div className={cn('flex shrink-0 justify-center py-2', className)}>
      <button
        type="button"
        disabled={paging.loadingOlder}
        className="rounded-full border border-border bg-background px-3 py-1 text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted/40 disabled:opacity-50"
        onClick={() => paging.loadOlderHistory()}
      >
        {paging.loadingOlder ? t('enterprise.loading') : t('enterprise.loading_older')}
      </button>
    </div>
  );
}
