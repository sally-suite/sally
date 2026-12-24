'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, ArrowUpCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from 'chat-list/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from 'chat-list/components/ui/dialog';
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

    // ESC / overlay click / top-right X all count as "remind me later" (24h),
    // matching the old inline card's X-button behavior.
    const handleOpenChange = (open: boolean) => {
        if (open) return;
        setVisible(false);
        localStorage.setItem(REMIND_KEY, String(Date.now()));
    };

    const handleDismiss = () => {
        setVisible(false);
        if (updateInfo) {
            localStorage.setItem(DISMISS_KEY, updateInfo.latestVersion);
        }
    };

    const handleDownload = async () => {
        if (updateInfo?.downloadUrl) {
            openUrl(updateInfo.downloadUrl);
        }
    };

    if (!updateInfo) return null;

    const hasNotes = !!updateInfo.releaseNotes?.trim();

    return (
        <Dialog open={visible} onOpenChange={handleOpenChange}>
            {/* Portal-based dialog: renders to document.body so it is never
                clipped by the sidebar panel. */}
            <DialogContent aria-describedby={undefined}>
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-base">
                        <ArrowUpCircle size={18} className="shrink-0 text-primary" />
                        {t('update.new_version_title', 'New version available')}
                    </DialogTitle>
                    <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
                        <span>
                            {t('update.current_version', 'Current')}: v
                            {updateInfo.currentVersion}
                        </span>
                        <span className="font-medium text-primary">
                            {t('update.latest_version', 'Latest')}: v
                            {updateInfo.latestVersion}
                        </span>
                    </DialogDescription>
                </DialogHeader>

                {hasNotes && (
                    <div className="max-h-48 overflow-y-auto rounded-md bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground whitespace-pre-wrap">
                        {updateInfo.releaseNotes}
                    </div>
                )}

                <DialogFooter className="gap-2 sm:gap-2">
                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={handleDismiss}
                        className="text-muted-foreground hover:text-foreground"
                    >
                        {t('update.dismiss', 'Dismiss')}
                    </Button>
                    <Button size="sm" onClick={handleDownload} className="gap-1">
                        <Download size={14} />
                        {t('update.download', 'Download')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
