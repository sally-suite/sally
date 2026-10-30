import { cn } from 'chat-list/lib/utils';

/** Compact icon controls (original doc workspace header sizing). */
export const documentWorkspaceHeaderIconButtonClass = cn(
  'inline-flex h-8 w-8 shrink-0 items-center justify-center',
  'rounded-md text-foreground',
  'transition-colors hover:bg-muted/80',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
);

export const documentWorkspaceHeaderBackButtonClass = cn(
  'shrink-0 p-1 rounded-md hover:bg-muted/80 text-foreground',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
);

export const documentWorkspaceHeaderShellClass = cn(
  'relative z-20 w-full border-b border-gray-200 dark:border-slate-800 bg-white dark:bg-black',
);

export const documentWorkspaceHeaderRowClass = cn(
  'flex flex-row items-center w-full px-1 overflow-hidden h-9 gap-0.5',
);

/** Standard lucide size in the compact header row */
export const documentWorkspaceHeaderIconClass = 'h-4 w-4';
