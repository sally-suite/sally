import React, { useContext, useEffect, useState } from 'react';
import Tooltip from '../tooltip';
import { Loader2, X, Globe, HardDrive, Cloud, Building2, Copy, Check } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import { openUrl } from 'chat-list/utils/common';
import { UserContext } from 'chat-list/store/userContext';
import { useTranslation } from 'react-i18next';
import { Button } from 'chat-list/components/ui/button';
import LanguageSwitch from '../language-switch';
import VersionPopupCard from 'chat-list/components/version-card';
import EnterpriseServerSettings from 'chat-list/components/enterprise-server-settings/index';
import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogDescription,
} from "chat-list/components/ui/dialog";

type ConnectionTab = 'local' | 'sally' | 'enterprise';

export default function LicenseSetting() {
    const { user, checkLicense, checkLicenseOnline, openLogin: open, setOpenLogin: setOpen } = useContext(UserContext);
    const [tab, setTab] = useState<ConnectionTab>('local');
    const [licenseKey, setLicenseKey] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [showVersionCard, setShowVersionCard] = useState(false);
    const [linkCopied, setLinkCopied] = useState(false);
    const { t, i18n } = useTranslation('base');

    const deployDocsUrl = i18n.resolvedLanguage?.startsWith('zh')
        ? 'https://sallybot.cn/offline-deployment/overview'
        : 'https://www.sally.bot/offline-deployment/overview';
    const copySourceUrl = async () => {
        try {
            await navigator.clipboard.writeText(deployDocsUrl);
            setLinkCopied(true);
            setTimeout(() => setLinkCopied(false), 2000);
        } catch {
            // clipboard unavailable, ignore
        }
    };

    const onConfirm = async () => {
        // Sally cloud activation: try online first, then offline key.
        setError('');
        setLoading(true);
        try {
            await checkLicenseOnline(licenseKey);
            setOpen(false);
            return;
        } catch (e: any) {
            // Online failed, try offline
            try {
                await checkLicense(licenseKey);
                setOpen(false);
                return;
            } catch (e2: any) {
                setError(e2.message || 'Activation failed');
            }
        } finally {
            setLoading(false);
        }
    };

    const onValueChange = (e: any) => {
        setLicenseKey(e.target.value);
    };

    const openDialog = (targetTab: ConnectionTab) => {
        setError('');
        setTab(targetTab);
        setOpen(true);
    };

    // When the dialog is opened externally (e.g. expired license on startup),
    // land on the Sally tab where the renewal notice lives.
    useEffect(() => {
        if (open && user?.expired) {
            setTab('sally');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const lang = i18n.resolvedLanguage;
    const isZh = lang?.startsWith('zh');
    const getVersionDisplay = (version: string | undefined, isZh: boolean | undefined) => {
        if (!version) return '';
        if (!isZh) return version.toUpperCase();
        const versionMap: Record<string, string> = {
            trial: '体验版',
            starter: '标准版',
            lite: '轻量版',
            flex: '灵活版',
            pro: '专业版',
            basic: '基础版',
            forever: '永久版',
        };
        return versionMap[version.toLowerCase()] || version.toUpperCase();
    };

    const isOnlineUser = user?.activationType === 'online';
    const hasSallyBadge = Boolean(user?.version) && user?.hasSallyLicense !== false;
    const isEnterpriseConnected = !!user?.isRemoteAuthenticated;

    // Bottom-bar connection status badge: enterprise > Sally version > local mode.
    const statusBadge = (() => {
        if (hasSallyBadge) {
            return (
                <>
                    <div
                        className='text-xs rounded-full border py-[2px] px-2 cursor-pointer whitespace-nowrap hover:bg-gray-100 dark:hover:bg-accent transition-colors dark:text-foreground dark:border-border'
                        onClick={() => isOnlineUser ? setShowVersionCard(true) : openDialog('sally')}
                        title={isOnlineUser ? t('common.click_to_view_quota', 'Click to view quota') : ''}
                    >
                        {getVersionDisplay(user?.version, isZh)}
                    </div>
                    {isOnlineUser && (
                        <VersionPopupCard
                            title={getVersionDisplay(user?.version, isZh)}
                            open={showVersionCard}
                            onClose={() => setShowVersionCard(false)}
                        />
                    )}
                </>
            );
        }
        if (isEnterpriseConnected) {
            return (
                <Tooltip tip={t('license.enterprise_connected_tip', 'Connected to enterprise server')}>
                    <div
                        className='block text-xs mr-2 rounded-md border px-3 py-1 cursor-pointer whitespace-nowrap text-gray-500 hover:text-gray-900 hover:bg-gray-150 dark:text-muted-foreground dark:hover:text-foreground dark:hover:bg-accent dark:border-border transition-colors'
                        onClick={() => openDialog('enterprise')}
                    >
                        <Building2 className='w-3 h-3 inline mr-1 -mt-[2px] text-emerald-500' />
                        {t('license.enterprise_connected', 'Enterprise Connected')}
                    </div>
                </Tooltip>
            );
        }
        return (
            <Tooltip tip={t('license.connect', 'Connect')}>
                <div
                    className='block text-xs mr-2 rounded-md border px-3 py-1 cursor-pointer whitespace-nowrap text-gray-500 hover:text-gray-900 hover:bg-gray-150 dark:text-muted-foreground dark:hover:text-foreground dark:hover:bg-accent dark:border-border transition-colors'
                    onClick={() => openDialog('local')}
                >
                    <HardDrive className='w-3 h-3 inline mr-1 -mt-[2px]' />
                    {t('license.local_mode', 'Local Mode')}
                </div>
            </Tooltip>
        );
    })();

    return (
        <>
            {statusBadge}

            <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) setOpen(false); }}>
                <DialogContent className="sm:max-w-[440px] p-0 gap-0 overflow-hidden flex flex-col max-h-[85vh] dark:bg-card dark:border-border" hideHeaderClose>
                    {/* Header: title + language switch, compact single row */}
                    <div className="relative shrink-0 flex items-center justify-center px-6 py-3 border-b border-gray-100 dark:border-border">
                        <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center">
                            <span className="text-xs text-gray-400 dark:text-muted-foreground">{t('common.change_language')}</span>
                            <LanguageSwitch />
                            <button
                                onClick={() => setOpen(false)}
                                className="rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none ml-2 dark:text-muted-foreground dark:hover:text-foreground"
                            >
                                <X className="h-4 w-4" />
                                <span className="sr-only">Close</span>
                            </button>
                        </div>
                        <DialogTitle className="text-base font-semibold text-gray-900 dark:text-foreground">
                            {t('license.connections_title', 'Connections')}
                        </DialogTitle>
                    </div>

                    {/* Connection tab toggle */}
                    <div className="flex items-center justify-center gap-2 px-6 pt-3 shrink-0">
                        <div className="flex items-center bg-gray-100 dark:bg-secondary rounded-lg p-0.5">
                            <button
                                className={`px-3 py-1 text-xs rounded-md transition-colors ${
                                    tab === 'local'
                                        ? 'bg-white dark:bg-muted text-gray-900 dark:text-foreground shadow-sm'
                                        : 'text-gray-500 dark:text-muted-foreground hover:text-gray-700 dark:hover:text-foreground'
                                }`}
                                onClick={() => { setError(''); setTab('local'); }}
                            >
                                <HardDrive className='w-3 h-3 inline mr-1 -mt-[1px]' />
                                {t('license.tab_local', 'Local')}
                            </button>
                            <button
                                className={`px-3 py-1 text-xs rounded-md transition-colors ${
                                    tab === 'sally'
                                        ? 'bg-white dark:bg-muted text-gray-900 dark:text-foreground shadow-sm'
                                        : 'text-gray-500 dark:text-muted-foreground hover:text-gray-700 dark:hover:text-foreground'
                                }`}
                                onClick={() => { setError(''); setTab('sally'); }}
                            >
                                <Cloud className='w-3 h-3 inline mr-1 -mt-[1px]' />
                                {t('license.tab_sally', 'Sally Cloud')}
                            </button>
                            <button
                                className={`px-3 py-1 text-xs rounded-md transition-colors ${
                                    tab === 'enterprise'
                                        ? 'bg-white dark:bg-muted text-gray-900 dark:text-foreground shadow-sm'
                                        : 'text-gray-500 dark:text-muted-foreground hover:text-gray-700 dark:hover:text-foreground'
                                }`}
                                onClick={() => { setError(''); setTab('enterprise'); }}
                            >
                                <Building2 className='w-3 h-3 inline mr-1 -mt-[1px]' />
                                {t('license.tab_enterprise', 'Enterprise Server')}
                            </button>
                        </div>
                    </div>

                    {/* Body */}
                    <div className="px-6 py-4 space-y-3 flex-1 min-h-0 overflow-y-auto">
                        {tab === 'enterprise' && (
                            <>
                                <EnterpriseServerSettings
                                    className="rounded-lg border border-gray-100 dark:border-border px-4 py-3"
                                    onAuthChange={() => setOpen(false)}
                                />
                                <div className="rounded-lg bg-gray-50 dark:bg-card border border-gray-100 dark:border-border px-4 py-3 space-y-2">
                                    <p className="text-xs text-gray-500 dark:text-muted-foreground leading-relaxed">
                                        {t('license.enterprise_oss_hint', 'No enterprise server yet? Sally Enterprise is available for download and self-hosting — send the deployment guide below to your IT team:')}
                                    </p>
                                    <div className="flex items-center justify-between gap-2">
                                        <span
                                            className="text-xs text-primary cursor-pointer hover:underline truncate"
                                            title={deployDocsUrl}
                                            onClick={() => openUrl(deployDocsUrl)}
                                        >
                                            {deployDocsUrl.replace('https://', '')}
                                        </span>
                                        <button
                                            className="flex-shrink-0 inline-flex items-center gap-1 text-xs text-gray-500 dark:text-muted-foreground hover:text-gray-900 dark:hover:text-foreground transition-colors"
                                            onClick={copySourceUrl}
                                        >
                                            {linkCopied
                                                ? <Check className="w-3 h-3 text-emerald-500" />
                                                : <Copy className="w-3 h-3" />}
                                            {linkCopied ? t('license.copied', 'Copied') : t('license.copy_link', 'Copy')}
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}

                        {tab === 'local' && (
                            <>
                                <DialogDescription className="text-sm text-gray-500 dark:text-muted-foreground text-center">
                                    {t('license.local_desc', 'Ready to use offline. Configure your own model API key to start chatting — no activation required.')}
                                </DialogDescription>
                                <Button
                                    variant="default"
                                    className="w-full h-10 rounded-lg text-sm font-medium"
                                    onClick={() => {
                                        setOpen(false);
                                        window.location.href = '/admin';
                                    }}
                                >
                                    {t('license.open_local_settings', 'Open Local Settings')}
                                </Button>
                                <div className="border-t border-gray-100 dark:border-border pt-3 text-xs text-gray-500 dark:text-muted-foreground space-y-2">
                                    <p>{t('license.also_connect', 'You can also connect to:')}</p>
                                    <p>
                                        <Cloud className='w-3 h-3 inline mr-1 -mt-[1px]' />
                                        {t('license.sally_cloud_desc', 'Sally Cloud — use cloud models without configuring an API key')}
                                    </p>
                                    <p>
                                        <Building2 className='w-3 h-3 inline mr-1 -mt-[1px]' />
                                        {t('license.enterprise_desc', 'Enterprise Server — connect to your self-hosted Sally Enterprise')}
                                    </p>
                                    <p className="text-gray-400 dark:text-muted-foreground">
                                        {t('license.mutual_exclusive_note', 'Note: the enterprise connection and Sally activation are mutually exclusive.')}
                                    </p>
                                </div>
                            </>
                        )}

                        {tab === 'sally' && (
                            <>
                                {loading && (
                                    <div className='flex flex-row justify-center py-8 dark:text-foreground'>
                                        <Loader2 className="animate-spin" width={24} height={24} />
                                    </div>
                                )}

                                {!loading && (
                                    <>
                                        <DialogDescription className="text-sm text-gray-500 dark:text-muted-foreground text-center">
                                            {user?.expired
                                                ? t('license.expired_desc', 'Your license key has expired. Please get a new key from our website and re-activate.')
                                                : t('license.sally_desc', 'Activate to use Sally AI cloud models, no API key required')}
                                        </DialogDescription>

                                        {/* Steps guide */}
                                        <div className="rounded-lg bg-gray-50 dark:bg-card border border-gray-100 dark:border-border px-4 py-3 space-y-2">
                                            <p className="text-xs font-medium text-gray-700 dark:text-foreground">
                                                {t('license.steps_title', 'Get your license key in 3 steps:')}
                                            </p>
                                            <ol className="text-xs text-gray-500 dark:text-muted-foreground space-y-1 list-none">
                                                <li>
                                                    <span className="font-medium text-gray-700 dark:text-foreground">1.</span>{' '}
                                                    {t('license.step1', 'Click the button below to sign up / log in on our website')}
                                                </li>
                                                <li>
                                                    <span className="font-medium text-gray-700 dark:text-foreground">2.</span>{' '}
                                                    {t('license.step2', 'Copy the online or offline license key from the console')}
                                                </li>
                                                <li>
                                                    <span className="font-medium text-gray-700 dark:text-foreground">3.</span>{' '}
                                                    {t('license.step3', 'Paste the key below and click "Activate Now"')}
                                                </li>
                                            </ol>
                                            <p className="text-xs text-gray-500 dark:text-muted-foreground leading-relaxed">
                                                {t('license.no_offline_key', 'No offline key in your console yet? Email sally-suite@hotmail.com to request one.')}
                                            </p>
                                        </div>

                                        {/* Primary CTA: go to website */}
                                        <Button
                                            variant="outline"
                                            disabled={loading}
                                            className="w-full h-10 rounded-lg text-sm font-medium border-primary/40 text-primary hover:bg-primary/5 dark:border-primary/40"
                                            onClick={() => openUrl(isZh ? 'https://sallybot.cn' : 'https://www.sally.bot')}
                                        >
                                            <Globe className="w-4 h-4 mr-1" />
                                            {user?.expired
                                                ? t('license.renew_button', 'Renew on our website')
                                                : t('license.get_key_button', 'Go to website to get a license key')}
                                        </Button>

                                        <div className="space-y-2">
                                            <Input
                                                placeholder={t('license.inputPlaceholder')}
                                                value={licenseKey}
                                                onChange={onValueChange}
                                                className="w-full h-10 text-sm dark:bg-card dark:text-foreground dark:border-border"
                                                onKeyDown={(e) => { if (e.key === 'Enter') onConfirm(); }}
                                            />
                                            {error && (
                                                <div className='space-y-1'>
                                                    <p className='text-red-500 text-xs dark:text-red-400'>
                                                        {error}
                                                    </p>
                                                    <p className='text-xs text-gray-500 dark:text-muted-foreground'>
                                                        {t('license.key_invalid_hint', 'Key invalid or expired?')}{' '}
                                                        <span
                                                            className='text-primary cursor-pointer hover:underline'
                                                            onClick={() => openUrl(isZh ? 'https://sallybot.cn' : 'https://www.sally.bot')}
                                                        >
                                                            {t('license.go_website_check', 'Go to the website to check or get a new one →')}
                                                        </span>
                                                    </p>
                                                </div>
                                            )}
                                        </div>

                                        {/* Action buttons */}
                                        <div className="flex flex-col sm:flex-row gap-2">
                                            <Button
                                                variant="default"
                                                disabled={loading}
                                                className="flex-1 h-10 rounded-lg text-sm font-medium"
                                                onClick={onConfirm}
                                            >
                                                {user?.expired
                                                    ? t('license.reactivate', 'Re-Activate')
                                                    : t('license.activateNow')}
                                            </Button>
                                            <Button
                                                variant="outline"
                                                disabled={loading}
                                                className="flex-1 h-10 rounded-lg text-sm font-medium"
                                                onClick={() => setOpen(false)}
                                            >
                                                {t('license.remindLater')}
                                            </Button>
                                        </div>

                                        {/* Contact info (single compact line) */}
                                        <div className="border-t border-gray-100 dark:border-border pt-2 mt-1 flex items-center justify-center gap-3 text-xs text-gray-400 dark:text-muted-foreground">
                                            <button
                                                onClick={() => openUrl(isZh ? 'https://sallybot.cn' : 'https://www.sally.bot')}
                                                className="hover:text-primary transition-colors cursor-pointer"
                                            >
                                                🌐 {t('license.website', 'Website')}
                                            </button>
                                            <a href="mailto:sally-suite@hotmail.com" className="hover:text-primary transition-colors">
                                                📧 sally-suite@hotmail.com
                                            </a>
                                            {isZh ? (
                                                <span className="flex items-center gap-1">
                                                    💬 {t('license.wechat', 'WeChat: sally-suite')}
                                                </span>
                                            ) : (
                                                <button onClick={() => openUrl('https://wa.me/19066504137')} className="hover:text-primary transition-colors cursor-pointer">
                                                    💬 WhatsApp: 19066504137
                                                </button>
                                            )}
                                        </div>
                                    </>
                                )}
                            </>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}
