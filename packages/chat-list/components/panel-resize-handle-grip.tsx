import React from 'react';
import { PanelResizeHandle } from 'react-resizable-panels';
import { cn } from 'chat-list/lib/utils';

const NO_DRAG_STYLE = { WebkitAppRegion: 'no-drag' } as React.CSSProperties;

export interface PanelResizeHandleGripProps {
    className?: string;
    /** Hide hit target when the adjacent panel is collapsed (no preview, etc.). */
    hidden?: boolean;
    onDragging?: (isDragging: boolean) => void;
}

/**
 * Split-pane resize handle. A single always-visible divider sits on the handle
 * (not on both adjacent panels) so preview ↔ chat and nav ↔ workspace stay one crisp line.
 */
export function PanelResizeHandleGrip({ className, hidden, onDragging }: PanelResizeHandleGripProps) {
    return (
        <PanelResizeHandle
            // Keep the cursor and the actual drag target on the divider. The
            // library's expanded hit margin can show a resize cursor over a
            // neighboring element even when that element wins pointer hit testing.
            hitAreaMargins={{ fine: 4, coarse: 4 }}
            // Keep the pointer stream attached to the handle while crossing
            // embedded previews. Without capture, an iframe can take over the
            // pointer after the first movement and the panel stops resizing.
            onPointerDownCapture={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
            }}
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
                    'bg-gray-200 transition-colors duration-150 dark:bg-border',
                    'group-data-[resize-handle-state=hover]:bg-gray-300 dark:group-data-[resize-handle-state=hover]:bg-muted-foreground/25',
                    'group-data-[resize-handle-state=drag]:bg-primary/70',
                )}
            />
        </PanelResizeHandle>
    );
}
