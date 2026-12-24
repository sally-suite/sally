import React from 'react';
import { cn } from 'chat-list/lib/utils';

const NO_DRAG_STYLE = { WebkitAppRegion: 'no-drag' } as React.CSSProperties;

export interface ColResizeEdgeGripProps {
    edge: 'left' | 'right';
    active?: boolean;
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
    className?: string;
}

const markBase =
    'pointer-events-none absolute transition-opacity duration-150 opacity-0 group-hover:opacity-100 group-active:opacity-100';

/** Standalone column resize edge; hover shows a full-height vertical line. */
export function ColResizeEdgeGrip({ edge, active, onPointerDown, className }: ColResizeEdgeGripProps) {
    return (
        <div
            role="separator"
            aria-orientation="vertical"
            onPointerDown={onPointerDown}
            style={NO_DRAG_STYLE}
            className={cn(
                // Overlay only (no flex width); line sits on the column edge.
                'group absolute top-0 z-30 h-full w-2 cursor-col-resize touch-none',
                edge === 'right' ? 'right-0 translate-x-1/2' : 'left-0 -translate-x-1/2',
                className,
            )}
        >
            <span
                aria-hidden
                className={cn(
                    markBase,
                    'inset-y-0 left-1/2 w-px -translate-x-1/2',
                    'bg-gray-300 dark:bg-muted',
                    active && '!opacity-100 bg-primary/70',
                )}
            />
        </div>
    );
}