'use client';

import React, { useEffect, useState } from 'react';
import { X, Download, ArrowUpCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
import { Button } from 'chat-list/components/ui/button';
import { openUrl } from 'chat-list/utils';

interface UpdateInfo {
    currentVersion: string;
    latestVersion: string;
    downloadUrl: string;
    releaseNotes: string;
}

const DISMISS_KEY = 'sally-update-dismissed';
const REMIND_KEY = 'sally-update-remind';

/**
 * Normalize language code to a format the version API expects.
 * e.g. 'en' → 'en-US', 'zh' → 'zh-CN', 'ja' → 'ja'
 */
function normalizeLangForVersionApi(lang: string): string {
    const supported: Record<string, string> = {
        en: 'en-US',
        zh: 'zh-CN',
        'zh-CN': 'zh-CN',
        'zh-TW': 'zh-TW',
        'zh-HK': 'zh-TW',
        ja: 'ja',
        'ja-JP': 'ja',
        ko: 'ko',
        fr: 'fr',
        de: 'de',
        es: 'es',
    };
    return supported[lang] || supported[lang.split('-')[0]] || 'en-US';
}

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

export default function UpdateNotification() {
    const { i18n, t } = useTranslation('base');
    const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
    const [visible, setVisible] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const [isLeaving, setIsLeaving] = useState(false);

    // Notify main process whenever language changes
    useEffect(() => {
        const api = (window as any).electronAPI;
        if (api?.setLanguage) {
            const lang = normalizeLangForVersionApi(
                i18n.resolvedLanguage || i18n.language || 'en-US'
            );
            api.setLanguage(lang);
        }
    }, [i18n.resolvedLanguage, i18n.language]);

    useEffect(() => {
        // Only listen in Electron environment
        if ((window as any).electronAPI?.onUpdateAvailable) {
            const dismissedVersion = localStorage.getItem(DISMISS_KEY);

            const cleanup = (window as any).electronAPI.onUpdateAvailable(
                (info: UpdateInfo) => {
                    if (info.latestVersion === dismissedVersion) return;
                    if (!isReminderExpired()) return;

                    setUpdateInfo(info);
                    setVisible(true);
                    setIsLeaving(false);
                }
            );

            return cleanup;
        }

        // ── Development mock helpers ─────────────────────────────────────
        // 1. Manual trigger: open console and run:
        //   window.__mockUpdate({ latestVersion: '2.0.0', releaseNotes: '...' })
//         (window as any).__mockUpdate = (overrides?: Partial<UpdateInfo>) => {
//             setUpdateInfo({
//                 currentVersion: '1.0.0',
//                 latestVersion: '1.1.0',
//                 downloadUrl: 'https://www.sally.bot/download',
//                 releaseNotes: `1. 新增LLM Wiki
// 2. 新增文件预览，包括Markdown，PDF等文件
// 3. 优化文件工具
// 4. 优化安装包大小`,
//                 ...overrides,
//             });
//             setVisible(true);
//             setIsLeaving(false);
//         };

        // 2. Auto mock on mount (once per session) when localStorage has:
        //    localStorage.setItem('mock-update', '1')
        if (localStorage.getItem('mock-update') === '1') {
            const timer = setTimeout(() => {
                (window as any).__mockUpdate?.();
            }, 1500);
            return () => clearTimeout(timer);
        }
    }, []);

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