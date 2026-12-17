import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Hand, Bot } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';

type HandoffApi = {
    getHandoff?: (payload: { sessionId: string }) => Promise<{ ok?: boolean; paused?: boolean }>;
    setHandoff?: (payload: { sessionId: string; paused: boolean }) => Promise<{ ok?: boolean; paused?: boolean }>;
};

export interface BrowserHandoffToggleProps {
    sessionId: string;
    className?: string;
    /** Icon-only control for compact browser chrome (tooltip + aria-label). */
    iconOnly?: boolean;
}

/**
 * User handoff: when paused, Agent bridge rejects click/type until resumed.
 */
export default function BrowserHandoffToggle({
    sessionId,
    className,
    iconOnly = false,
}: BrowserHandoffToggleProps) {
    const { t } = useTranslation(['base']);
    const [paused, setPaused] = useState(false);
    const [ready, setReady] = useState(false);

    const api = (window as Window & { electronAPI?: { browser?: HandoffApi } }).electronAPI?.browser;

    const sync = useCallback(async () => {
        if (!api?.getHandoff) return;
        const res = await api.getHandoff({ sessionId });
        if (res?.ok) setPaused(Boolean(res.paused));
    }, [api, sessionId]);

    useEffect(() => {
        const has = Boolean(api?.getHandoff && api?.setHandoff);
        setReady(has);
        if (has) void sync();
    }, [api, sync, sessionId]);

    const toggle = useCallback(async () => {
        if (!api?.setHandoff) return;
        const next = !paused;
        const res = await api.setHandoff({ sessionId, paused: next });
        if (res?.ok) setPaused(Boolean(res.paused));
    }, [api, sessionId, paused]);

    if (!ready) return null;

    const title = paused
        ? t('desk.browser_handoff_resume', 'Resume Agent browser control')
        : t('desk.browser_handoff_pause', 'Pause Agent — you control the page');
    const label = paused
        ? t('desk.browser_handoff_you', 'You')
        : t('desk.browser_handoff_agent', 'Agent');

    if (iconOnly) {
        return (
            <button
                type="button"
                onClick={() => void toggle()}
                className={cn(
                    'shrink-0 rounded p-1 disabled:opacity-40',
                    paused
                        ? 'bg-amber-100 text-amber-900 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-200'
                        : 'text-muted-foreground hover:bg-gray-200 hover:text-foreground dark:hover:bg-accent',
                    className,
                )}
                title={title}
                aria-label={`${label}. ${title}`}
            >
                {paused ? <Hand className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
            </button>
        );
    }

    return (
        <button
            type="button"
            onClick={() => void toggle()}
            className={cn(
                'flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium',
                paused
                    ? 'bg-amber-100 text-amber-900 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-200'
                    : 'text-muted-foreground hover:bg-gray-200 dark:hover:bg-accent',
                className,
            )}
            title={title}
        >
            {paused ? <Hand className="h-3 w-3" /> : <Bot className="h-3 w-3" />}
            <span>{label}</span>
        </button>
    );
}