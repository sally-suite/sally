import React from 'react';
import { cn } from 'chat-list/lib/utils';

/** Compact count for header chips (9+ cap matches online badge). */
export function formatUnreadBadgeCount(count: number): string {
  if (count > 99) return '99+';
  if (count > 9) return '9+';
  return String(count);
}

export function UnreadCountBadge({
  count,
  variant,
  prefix,
  className,
  title,
}: {
  count: number;
  variant: 'room' | 'mention' | 'muted';
  prefix?: string;
  className?: string;
  title?: string;
}) {
  const active = count > 0;
  return (
    <span
      className={cn(
        'inline-flex min-w-[16px] h-4 items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none tabular-nums',
        variant === 'room' &&
          (active
            ? 'bg-amber-500 text-white dark:bg-amber-600 ring-2 ring-amber-200 dark:ring-amber-800'
            : 'bg-muted/80 text-muted-foreground ring-1 ring-border'),
        variant === 'mention' &&
          (active
            ? 'bg-primary text-primary-foreground ring-2 ring-primary/30'
            : 'bg-muted/80 text-muted-foreground ring-1 ring-border'),
        variant === 'muted' && 'bg-muted/70 text-muted-foreground ring-1 ring-border/80',
        className,
      )}
      title={title}
    >
      {prefix}
      {formatUnreadBadgeCount(count)}
    </span>
  );
}
