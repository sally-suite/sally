import React, { useState } from 'react';
import { cn } from 'chat-list/lib/utils';
import { ColResizeDragShield } from 'chat-list/components/col-resize-drag-shield';
import { ColResizeEdgeGrip } from 'chat-list/components/col-resize-edge-grip';
import { useColResizeDrag } from 'chat-list/hook/useColResizeDrag';

const DEFAULT_WIDTH = 288;
const MIN_WIDTH = 220;
const MAX_WIDTH = 520;

function readStoredWidth(storageKey: string, fallback: number): number {
    if (typeof window === 'undefined') return fallback;
    const saved = localStorage.getItem(storageKey);
    if (!saved) return fallback;
    const n = parseInt(saved, 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, n));
}

export interface WorkspaceListSidebarLayoutProps {
    storageKey: string;
    defaultWidth?: number;
    sidebar: React.ReactNode;
    main: React.ReactNode;
}

/**
 * Files / skills pages: resizable left tree column + flexible main (usually ChatWorkspace).
 */
export function WorkspaceListSidebarLayout({
    storageKey,
    defaultWidth = DEFAULT_WIDTH,
    sidebar,
    main,
}: WorkspaceListSidebarLayoutProps) {
    const [sidebarWidth, setSidebarWidth] = useState(() => readStoredWidth(storageKey, defaultWidth));

    const { isDragging, handlePointerDown } = useColResizeDrag(
        () => sidebarWidth,
        (width) => {
            setSidebarWidth(width);
            localStorage.setItem(storageKey, String(width));
        },
        {
            min: MIN_WIDTH,
            max: MAX_WIDTH,
            resolveWidth: (startWidth, deltaX) => startWidth + deltaX,
        },
    );

    return (
        <div className="relative h-full w-full overflow-hidden">
            <ColResizeDragShield active={isDragging} />
            <div className="flex h-full w-full overflow-hidden">
                <div
                    className={cn(
                        'relative h-full shrink-0 min-w-0',
                        !isDragging && 'transition-[width] duration-200',
                    )}
                    style={{ width: sidebarWidth }}
                >
                    {sidebar}
                    <ColResizeEdgeGrip edge="right" active={isDragging} onPointerDown={handlePointerDown} />
                </div>
                <div className="min-w-0 h-full flex-1">{main}</div>
            </div>
        </div>
    );
}