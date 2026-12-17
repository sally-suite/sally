import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Minus, Plus } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';

type ZoomAction = 'in' | 'out' | 'reset';

type BrowserZoomApi = {
    getZoom?: (payload: { sessionId: string }) => Promise<{ ok?: boolean; zoomFactor?: number }>;
    setZoom?: (payload: {
        sessionId: string;
        action?: ZoomAction;
    }) => Promise<{ ok?: boolean; zoomFactor?: number }>;
};

export interface BrowserZoomControlsProps {
    sessionId: string;
    className?: string;
}

export default function BrowserZoomControls({ sessionId, className }: BrowserZoomControlsProps) {
    const { t } = useTranslation(['base']);
    const [zoomPercent, setZoomPercent] = useState(100);
    const [ready, setReady] = useState(false);

    const api = (window as Window & { electronAPI?: { browser?: BrowserZoomApi } }).electronAPI?.browser;

    const syncZoom = useCallback(async () => {
        if (!api?.getZoom) return;
        const res = await api.getZoom({ sessionId });
        if (res?.zoomFactor) {
            setZoomPercent(Math.round(res.zoomFactor * 100));
        }
    }, [api, sessionId]);

    useEffect(() => {
        const hasZoom = Boolean(api?.getZoom && api?.setZoom);
        setReady(hasZoom);
        if (hasZoom) void syncZoom();
    }, [api, syncZoom, sessionId]);

    const applyZoom = useCallback(async (action: ZoomAction) => {
        if (!api?.setZoom) return;
        const res = await api.setZoom({ sessionId, action });
        if (res?.zoomFactor) {
            setZoomPercent(Math.round(res.zoomFactor * 100));
        }
    }, [api, sessionId]);

    if (!ready) return null;

    return (
        <div className={cn('flex shrink-0 items-center gap-0.5', className)}>
            <button
                type="button"
                onClick={() => void applyZoom('out')}
                className="rounded p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-600 dark:hover:bg-accent dark:hover:text-foreground"
                title={t('desk.browser_zoom_out', 'Zoom out')}
                aria-label={t('desk.browser_zoom_out', 'Zoom out')}
            >
                <Minus className="h-3.5 w-3.5" />
            </button>
            <button
                type="button"
                onClick={() => void applyZoom('reset')}
                className="min-w-[2.75rem] rounded px-1 py-0.5 text-center text-[10px] tabular-nums text-muted-foreground hover:bg-gray-200 hover:text-foreground dark:hover:bg-accent"
                title={t('desk.browser_zoom_reset', 'Reset zoom (100%)')}
            >
                {zoomPercent}%
            </button>
            <button
                type="button"
                onClick={() => void applyZoom('in')}
                className="rounded p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-600 dark:hover:bg-accent dark:hover:text-foreground"
                title={t('desk.browser_zoom_in', 'Zoom in')}
                aria-label={t('desk.browser_zoom_in', 'Zoom in')}
            >
                <Plus className="h-3.5 w-3.5" />
            </button>
        </div>
    );
}