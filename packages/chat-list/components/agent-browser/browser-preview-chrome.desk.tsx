import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Loader2, RotateCw, X } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import BrowserZoomControls from 'chat-list/components/agent-browser/browser-zoom-controls.desk';
import BrowserHandoffToggle from 'chat-list/components/agent-browser/browser-handoff-toggle.desk';
import { openUrlInEmbeddedBrowser } from 'chat-list/service/browser-history';
import { WorkspaceSplitColumnHeader } from 'chat-list/components/workspace-split-column-header';

type NavigationState = {
    url?: string;
    title?: string;
    loading?: boolean;
    canGoBack?: boolean;
    canGoForward?: boolean;
};

type BrowserChromeApi = {
    getNavigationState?: (payload: { sessionId: string }) => Promise<NavigationState & { ok?: boolean }>;
    goBack?: (payload: { sessionId: string }) => Promise<NavigationState & { ok?: boolean }>;
    goForward?: (payload: { sessionId: string }) => Promise<NavigationState & { ok?: boolean }>;
    reload?: (payload: { sessionId: string }) => Promise<NavigationState & { ok?: boolean }>;
};

function normalizeAddressInput(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
}

export interface BrowserPreviewChromeProps {
    sessionId: string;
    projectId: number;
    onClose: () => void;
}

export default function BrowserPreviewChrome({
    sessionId,
    projectId,
    onClose,
}: BrowserPreviewChromeProps) {
    const { t } = useTranslation(['base']);
    const [ready, setReady] = useState(false);
    const [nav, setNav] = useState<NavigationState>({});
    const [addressDraft, setAddressDraft] = useState('');
    const [addressFocused, setAddressFocused] = useState(false);
    const [navBusy, setNavBusy] = useState(false);

    const api = (window as Window & { electronAPI?: { browser?: BrowserChromeApi } }).electronAPI
        ?.browser;

    const applyNavState = useCallback((state: NavigationState) => {
        setNav(state);
        if (!addressFocused) {
            setAddressDraft(state.url || '');
        }
    }, [addressFocused]);

    const syncNavigation = useCallback(async () => {
        if (!api?.getNavigationState) return;
        const res = await api.getNavigationState({ sessionId });
        if (res?.ok !== false) applyNavState(res);
    }, [api, sessionId, applyNavState]);

    useEffect(() => {
        const hasNav = Boolean(api?.getNavigationState);
        setReady(hasNav);
        if (!hasNav) return;
        void syncNavigation();
        const interval = window.setInterval(() => void syncNavigation(), 1200);
        const onHistory = () => void syncNavigation();
        window.addEventListener('sally:browser-history-changed', onHistory);
        return () => {
            window.clearInterval(interval);
            window.removeEventListener('sally:browser-history-changed', onHistory);
        };
    }, [api, syncNavigation]);

    const runNavAction = useCallback(
        async (fn: () => Promise<(NavigationState & { ok?: boolean }) | undefined>) => {
            if (!fn) return;
            setNavBusy(true);
            try {
                const res = await fn();
                if (res && res.ok !== false) applyNavState(res);
                else await syncNavigation();
            } finally {
                setNavBusy(false);
            }
        },
        [applyNavState, syncNavigation],
    );

    const handleBack = () => {
        if (!api?.goBack || !nav.canGoBack) return;
        void runNavAction(() => api.goBack!({ sessionId }));
    };

    const handleForward = () => {
        if (!api?.goForward || !nav.canGoForward) return;
        void runNavAction(() => api.goForward!({ sessionId }));
    };

    const handleReload = () => {
        if (!api?.reload) return;
        void runNavAction(() => api.reload!({ sessionId }));
    };

    const submitAddress = async () => {
        const url = normalizeAddressInput(addressDraft);
        if (!url) return;
        setNavBusy(true);
        try {
            await openUrlInEmbeddedBrowser(projectId, sessionId, url);
            window.dispatchEvent(new CustomEvent('sally:browser-history-changed'));
            await syncNavigation();
        } catch {
            /* openUrlInEmbeddedBrowser surfaces via history sidebar pattern; ignore toast here */
        } finally {
            setNavBusy(false);
            setAddressFocused(false);
        }
    };

    const iconBtnClass =
        'shrink-0 rounded p-1 text-muted-foreground hover:bg-gray-200 hover:text-foreground disabled:opacity-40 dark:hover:bg-accent';

    if (!ready) {
        return (
            <WorkspaceSplitColumnHeader className="gap-1">
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                    {t('desk.agent_browser', 'Agent browser')}
                </span>
                <button
                    type="button"
                    onClick={onClose}
                    className={iconBtnClass}
                    aria-label={t('common.close', 'Close')}
                >
                    <X className="h-4 w-4" />
                </button>
            </WorkspaceSplitColumnHeader>
        );
    }

    return (
        <WorkspaceSplitColumnHeader className="gap-1">
            <button
                type="button"
                onClick={handleBack}
                disabled={!nav.canGoBack || navBusy}
                className={iconBtnClass}
                title={t('desk.browser_back', 'Back')}
                aria-label={t('desk.browser_back', 'Back')}
            >
                <ChevronLeft className="h-4 w-4" />
            </button>
            <button
                type="button"
                onClick={handleForward}
                disabled={!nav.canGoForward || navBusy}
                className={iconBtnClass}
                title={t('desk.browser_forward', 'Forward')}
                aria-label={t('desk.browser_forward', 'Forward')}
            >
                <ChevronRight className="h-4 w-4" />
            </button>
            <button
                type="button"
                onClick={handleReload}
                disabled={navBusy}
                className={iconBtnClass}
                title={t('desk.browser_reload', 'Reload')}
                aria-label={t('desk.browser_reload', 'Reload')}
            >
                {nav.loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                    <RotateCw className="h-3.5 w-3.5" />
                )}
            </button>
            <form
                className="min-w-0 flex-1"
                onSubmit={(e) => {
                    e.preventDefault();
                    void submitAddress();
                }}
            >
                <input
                    type="text"
                    inputMode="url"
                    value={addressDraft}
                    onChange={(e) => setAddressDraft(e.target.value)}
                    onFocus={() => setAddressFocused(true)}
                    onBlur={() => {
                        setAddressFocused(false);
                        setAddressDraft(nav.url || addressDraft);
                    }}
                    placeholder={t('desk.browser_address_placeholder', 'Enter URL')}
                    className={cn(
                        'h-6 w-full rounded border border-input bg-background px-2 text-[11px] text-foreground',
                        'focus:outline-none focus:ring-1 focus:ring-ring',
                    )}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                />
            </form>
            <BrowserZoomControls sessionId={sessionId} />
            <BrowserHandoffToggle sessionId={sessionId} iconOnly />
            <button
                type="button"
                onClick={onClose}
                className={iconBtnClass}
                title={t('common.close', 'Close')}
                aria-label={t('common.close', 'Close')}
            >
                <X className="h-4 w-4" />
            </button>
        </WorkspaceSplitColumnHeader>
    );
}