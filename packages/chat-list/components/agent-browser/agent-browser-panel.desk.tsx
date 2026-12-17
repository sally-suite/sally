import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Globe, Loader2 } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { BROWSER_LAYOUT_RESYNC_EVENT } from 'chat-list/utils/desk-browser-session';

declare global {
    interface Window {
        electronAPI?: {
            browser?: {
                setLayout: (layout: {
                    sessionId: string;
                    x: number;
                    y: number;
                    width: number;
                    height: number;
                    visible: boolean;
                }) => Promise<{ ok: boolean }>;
            };
        };
    }
}

export interface AgentBrowserPanelProps {
    sessionId: string;
    className?: string;
    /** Shown when the native WebContentsView has not reported a title yet. */
    placeholderTitle?: string;
    /** When false, only the WebContentsView target area is rendered (header lives in parent). */
    showHeader?: boolean;
}

/**
 * Reports layout bounds to Electron Main so the Agent browser WebContentsView
 * aligns with this panel. CDP / navigation runs in Main + server tools.
 */
export default function AgentBrowserPanel(props: AgentBrowserPanelProps) {
    const { sessionId, className, placeholderTitle, showHeader = true } = props;
    const { t } = useTranslation(['base']);
    const rootRef = useRef<HTMLDivElement>(null);
    const [ready, setReady] = useState(false);

    const pushLayout = useCallback(() => {
        const api = window.electronAPI?.browser?.setLayout;
        const el = rootRef.current;
        if (!api || !el) return;
        const rect = el.getBoundingClientRect();
        void api({
            sessionId,
            x: Math.round(rect.left),
            y: Math.round(rect.top),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
            visible: rect.width > 8 && rect.height > 8,
        });
    }, [sessionId]);

    useEffect(() => {
        setReady(Boolean(window.electronAPI?.browser?.setLayout));
    }, []);

    useEffect(() => {
        if (!ready) return;
        const el = rootRef.current;
        if (!el) return;
        const ro = new ResizeObserver(() => pushLayout());
        ro.observe(el);
        pushLayout();
        return () => {
            ro.disconnect();
            void window.electronAPI?.browser?.setLayout({
                sessionId,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                visible: false,
            });
        };
    }, [ready, pushLayout, sessionId]);

    useEffect(() => {
        if (!ready) return;
        const onResync = () => pushLayout();
        window.addEventListener(BROWSER_LAYOUT_RESYNC_EVENT, onResync);
        return () => window.removeEventListener(BROWSER_LAYOUT_RESYNC_EVENT, onResync);
    }, [ready, pushLayout]);

    return (
        <div className={cn('flex h-full min-h-0 flex-1 flex-col bg-muted/30', className)}>
            {showHeader ? (
                <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2 text-xs text-muted-foreground dark:border-border">
                    <Globe className="h-3.5 w-3.5" />
                    <span>
                        {placeholderTitle || t('desk.agent_browser', 'Agent browser')}
                    </span>
                </div>
            ) : null}
            <div
                ref={rootRef}
                className="relative min-h-0 flex-1 overflow-hidden bg-white dark:bg-card"
            >
                {!ready && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="h-5 w-5 animate-spin" />
                        <span>{t('desk.agent_browser_unavailable', 'Embedded browser is only available in Sally desk.')}</span>
                    </div>
                )}
            </div>
        </div>
    );
}