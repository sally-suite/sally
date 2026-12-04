import React from 'react';
import { cn } from 'chat-list/lib/utils';
import useMacElectron from 'chat-list/hook/useMacElectron';

const APP_REGION_DRAG = { WebkitAppRegion: 'drag' } as React.CSSProperties;
const APP_REGION_NO_DRAG = { WebkitAppRegion: 'no-drag' } as React.CSSProperties;

export function appRegionStyle(region: 'drag' | 'no-drag'): React.CSSProperties {
    return region === 'drag' ? APP_REGION_DRAG : APP_REGION_NO_DRAG;
}

interface ElectronTitleBarProps {
    className?: string;
    /** Interactive controls in the title bar (wrapped in no-drag). */
    center?: React.ReactNode;
}

/**
 * macOS Electron drag strip for hidden title bar windows.
 * Left/right flex spacers inherit drag; center slot stays clickable.
 */
export function ElectronTitleBar({ className, center }: ElectronTitleBarProps) {
    const isMacElectron = useMacElectron();
    if (!isMacElectron) return null;

    return (
        <div className={cn('flex h-8 shrink-0 items-center', className)} style={APP_REGION_DRAG}>
            <div className="min-w-0 flex-1" aria-hidden />
            {center ? (
                <div className="shrink-0" style={APP_REGION_NO_DRAG}>
                    {center}
                </div>
            ) : null}
            <div className="min-w-0 flex-1" aria-hidden />
        </div>
    );
}