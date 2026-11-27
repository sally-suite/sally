import React from 'react';
import { PanelResizeHandle } from 'react-resizable-panels';
import { cn } from 'chat-list/lib/utils';

const NO_DRAG_STYLE = { WebkitAppRegion: 'no-drag' } as React.CSSProperties;

const gripVisible =
    'opacity-0 transition-opacity duration-150 group-data-[resize-handle-state=hover]:opacity-100 group-data-[resize-handle-state=drag]:opacity-100';

export interface PanelResizeHandleGripProps {
    className?: string;
    /** Hide hit target when the adjacent panel is collapsed (no preview, etc.). */
    hidden?: boolean;
    onDragging?: (isDragging: boolean) => void;
}

/** Split-pane resize handle; shows a full-height vertical line on hover / drag. */
export function PanelResizeHandleGrip({ className, hidden, onDragging }: PanelResizeHandleGripProps) {
    return (
        <PanelResizeHandle
            hitAreaMargins={{ fine: 8, coarse: 16 }}
            className={cn(
                // Layout width is 1px so panels sit flush; library hitAreaMargins widen the grab zone.
                'group relative z-20 w-px shrink-0 bg-transparent',
                hidden && 'w-0 overflow-hidden pointer-events-none',
                className,
            )}
            style={NO_DRAG_STYLE}
            onDragging={onDragging}
        >
            <span
                aria-hidden
                className={cn(
                    'pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2',
                    'bg-gray-300 dark:bg-muted',
                    'group-data-[resize-handle-state=drag]:bg-primary/70',
                    gripVisible,
                )}
            />
        </PanelResizeHandle>
    );
}