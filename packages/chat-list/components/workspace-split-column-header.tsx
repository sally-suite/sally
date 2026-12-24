import React from 'react';
import { cn } from 'chat-list/lib/utils';

/** Matches Filumo preview toolbar height (32px) — library column ↔ preview column alignment. */
export const workspaceSplitColumnHeaderClass =
    'flex h-8 min-h-8 max-h-8 shrink-0 items-center gap-2 border-b border-gray-200 px-2 dark:border-border';

export const workspaceSplitColumnTitleClass =
    'min-w-0 truncate text-xs font-medium text-gray-800 dark:text-foreground';

export function WorkspaceSplitColumnHeader({
    className,
    children,
    ...props
}: React.HTMLAttributes<HTMLDivElement>) {
    return (
        <div className={cn(workspaceSplitColumnHeaderClass, className)} {...props}>
            {children}
        </div>
    );
}