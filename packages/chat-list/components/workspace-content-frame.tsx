import React from 'react';
import { cn } from 'chat-list/lib/utils';

interface WorkspaceContentFrameProps {
    children: React.ReactNode;
    className?: string;
}

/**
 * Rounded “card” shell for the main workspace (everything right of nav-left).
 */
export function WorkspaceContentFrame({ children, className }: WorkspaceContentFrameProps) {
    return (
        <div
            className={cn(
                'box-border h-full w-full min-h-0',
                'bg-gray-100/90 dark:bg-background',
                'p-1 sm:p-1.5',
                className,
            )}
        >
            <div
                className={cn(
                    'h-full w-full min-h-0 min-w-0 overflow-hidden',
                    'rounded-xl sm:rounded-2xl',
                    'border border-gray-200/90 dark:border-border/90',
                    'bg-white dark:bg-card',
                    'shadow-sm shadow-black/[0.04] dark:shadow-none',
                )}
            >
                {children}
            </div>
        </div>
    );
}