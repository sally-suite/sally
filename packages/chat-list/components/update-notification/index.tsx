'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { X, Download, ArrowUpCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
import { Button } from 'chat-list/components/ui/button';
import { openUrl } from 'chat-list/utils';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';

interface UpdateInfo {
    currentVersion: string;
    latestVersion: string;
    downloadUrl: string;
    releaseNotes: string;
}

const DISMISS_KEY = 'sally-update-dismissed';
const REMIND_KEY = 'sally-update-remind';

/**
 * Check if a reminder timestamp has expired (> 24h)
 */
function isReminderExpired(): boolean {
    try {
        const raw = localStorage.getItem(REMIND_KEY);
        if (!raw) return true;
        const ts = parseInt(raw, 10);
        return Date.now() - ts > 24 * 60 * 60 * 1000;
    } catch {
        return true;
    }
}

/** Semver comparison: returns true if remote is strictly newer than local. */
function isNewerVersion(remote: string, local: string): boolean {
    const r = remote.split('.').map(Number);
    const l = local.split('.').map(Number);
    for (let i = 0; i < Math.max(r.length, l.length); i++) {
        const rp = r[i] || 0;
        const lp = l[i] || 0;
        if (rp > lp) return true;
        if (rp < lp) return false;
    }
    return false;
}

export default function UpdateNotification() {
    const { i18n, t } = useTranslation('base');
    const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
    const [visible, setVisible] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const [isLeaving, setIsLeaving] = useState(false);

    const checkVersion = useCallback(async () => {
        try {
            const lang = i18n.resolvedLanguage || i18n.language || 'en-US';
            const url = `${SHEET_CHAT_SITE}/api/version?lang=${encodeURIComponent(lang)}`;
            const res = await fetch(url);
            const json = await res.json();
            const remoteVersion = json.version;
            if (!remoteVersion) return;

            let currentVersion = '0.0.0';
            try {
                const api = (window as any).electronAPI;
                currentVersion = api?.getVersion
                    ? await api.getVersion()
                    : '0.0.0';
            } catch {
                currentVersion = '0.0.0';
            }

            if (!isNewerVersion(remoteVersion, currentVersion)) return;

            const dismissedVersion = localStorage.getItem(DISMISS_KEY);
            if (remoteVersion === dismissedVersion) return;
            if (!isReminderExpired()) return;

            setUpdateInfo({
                currentVersion,
                latestVersion: remoteVersion,
                downloadUrl: json.downloadUrl || '',
                releaseNotes: json.releaseNotes || '',
            });
            setVisible(true);
            setIsLeaving(false);
        } catch {
            // Silently ignore network/server errors
        }
    }, [i18n.resolvedLanguage, i18n.language]);

    // Check on mount
    useEffect(() => {
        checkVersion();
    }, [checkVersion]);

    // Check on window focus
    useEffect(() => {
        const onFocus = () => checkVersion();
        window.addEventListener('focus', onFocus);
        return () => window.removeEventListener('focus', onFocus);
    }, [checkVersion]);

    const animateClose = (callback: () => void) => {
        setIsLeaving(true);
        setTimeout(() => {
            callback();
            setIsLeaving(false);
        }, 280);
    };

    const handleDismiss = () => {
        animateClose(() => {
            setVisible(false);
            if (updateInfo) {
                localStorage.setItem(DISMISS_KEY, updateInfo.latestVersion);
            }
        });
    };

    const handleRemindLater = () => {
        animateClose(() => {
            setVisible(false);
            localStorage.setItem(REMIND_KEY, String(Date.now()));
        });
    };

    const handleDownload = async () => {
        if (updateInfo?.downloadUrl) {
            openUrl(updateInfo.downloadUrl);
        }
    };

    if (!updateInfo || !visible) return null;

    const hasNotes = !!updateInfo.releaseNotes?.trim();

    return (
        <div
            className={cn(
                'mx-3 mb-3 rounded-lg border bg-gradient-to-br from-primary/10 to-background shadow-sm overflow-hidden transition-all duration-300 ease-out',
                'dark:from-primary/20 dark:to-slate-900 dark:border-slate-700',
                isLeaving
                    ? 'opacity-0 scale-95 translate-y-1'
                    : 'opacity-100 scale-100 translate-y-0'
            )}
        >
            {/* Header */}
            <div className="flex items-start gap-2 px-3 pt-3 pb-2">
                <div className="mt-0.5 shrink-0 w-6 h-6 rounded-full bg-primary/15 flex items-center justify-center">
                    <ArrowUpCircle size={14} className="text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground leading-tight">
                            {t('update.new_version_title', 'New version available')}
                        </span>
                        <button
                            onClick={handleRemindLater}
                            className="shrink-0 p-0.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                            title={t('update.remind_later', 'Remind me later')}
                        >
                            <X size={12} />
                        </button>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                        <span>
                            {t('update.current_version', 'Current')}: v
                            {updateInfo.currentVersion}
                        </span>
                        <span className="text-primary font-medium">
                            {t('update.latest_version', 'Latest')}: v
                            {updateInfo.latestVersion}
                        </span>
                    </div>
                </div>
            </div>

            {/* Expandable release notes */}
            {hasNotes && (
                <div className="px-3 pb-1">
                    <button
                        onClick={() => setExpanded((p) => !p)}
                        className="flex items-center gap-1 text-xs text-primary hover:underline transition-colors"
                    >
                        {expanded ? (
                            <>
                                <ChevronUp size={12} />
                                {t('update.show_less', 'Show less')}
                            </>
                        ) : (
                            <>
                                <ChevronDown size={12} />
                                {t('update.show_more', 'Show more')}
                            </>
                        )}
                    </button>
                    <div
                        className={cn(
                            'overflow-hidden text-xs text-muted-foreground leading-relaxed transition-all duration-300',
                            expanded ? 'max-h-40 mt-1.5' : 'max-h-0'
                        )}
                    >
                        <pre className="pb-1 text-xs">
                            {updateInfo.releaseNotes}
                        </pre>
                    </div>
                </div>
            )}

            {/* Actions */}
            <div className="flex items-center gap-2 px-3 pb-3 pt-1">
                <Button
                    size="sm"
                    onClick={handleDownload}
                    className="h-7 text-xs flex-1 gap-1"
                >
                    <Download size={13} />
                    {t('update.download', 'Download')}
                </Button>
                <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleDismiss}
                    className="h-7 text-xs px-2 text-muted-foreground hover:text-foreground"
                >
                    {t('update.dismiss', 'Dismiss')}
                </Button>
            </div>
        </div>
    );
}