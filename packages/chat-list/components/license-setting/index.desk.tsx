import React, { useContext, useEffect, useState } from 'react';
import Tooltip from '../tooltip';
import { Loader2, KeyRound, X, Globe, CreditCard } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import { getToken } from 'chat-list/local/local';
import { openUrl } from 'chat-list/utils/common';
import { UserContext } from 'chat-list/store/userContext';
import { useTranslation } from 'react-i18next';
import Button from '../button';
import LanguageSwitch from '../language-switch';
import VersionPopupCard from 'chat-list/components/version-card';
import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogDescription,
} from "chat-list/components/ui/dialog";

const memStore = {
    init: false
};

export default function LicenseSetting() {
    const { user, loading: authLoading, checkLicense, checkLicenseOnline, openLogin: open, setOpenLogin: setOpen, signOut } = useContext(UserContext);
    const [licenseKey, setLicenseKey] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [activationMode, setActivationMode] = useState<'auto' | 'offline'>('auto');
    const [showVersionCard, setShowVersionCard] = useState(false);
    const { t, i18n } = useTranslation('base');

    const onOnlineActivate = async () => {
        // Try online activation first
        try {
            setError('');
            setLoading(true);
            await checkLicenseOnline(licenseKey);
            setOpen(false);
            return true;
        } catch (e: any) {
            // Online activation failed, store the error but don't close
            setError(e.message);
            return false;
        } finally {
            setLoading(false);
        }
    };

    const onOfflineActivate = async () => {
        try {
            setError('');
            setLoading(true);
            await checkLicense(licenseKey);
            setOpen(false);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setLoading(false);
        }
    };

    const onConfirm = async () => {
        // Auto mode: try online first, then offline
        if (activationMode === 'auto') {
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
        } else if (activationMode === 'offline') {
            await onOfflineActivate();
        }
    };

    const onValueChange = (e: any) => {
        setLicenseKey(e.target.value);
    };

    const showSignIn = () => {
        setOpen(true);
    };

    const checkKey = async () => {
        const token = await getToken();
        if (!token) {
            setOpen(true);
            if (memStore.init) {
                return;
            }
            memStore.init = true;
        }
    };

    useEffect(() => {
        if (!authLoading) {
            checkKey();
        }
    }, [authLoading]);

    const lang = i18n.resolvedLanguage;
    const isZh = lang?.startsWith('zh');
    const getVersionDisplay = (version: string | undefined, isZh: boolean | undefined) => {
        if (!version) return '';
        if (!isZh) return version.toUpperCase();
        const versionMap: Record<string, string> = {
            trial: '体验版',
            starter: '标准版',
        };
        return versionMap[version.toLowerCase()] || version.toUpperCase();
    };
    if (user?.isAuthenticated) {
        const isOnlineUser = user?.activationType === 'online';
        return (
            <>
                <div
                    className='text-xs rounded-full border py-[2px] px-2 cursor-pointer whitespace-nowrap hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors dark:text-slate-300 dark:border-slate-700'
                    onClick={() => isOnlineUser ? setShowVersionCard(true) : undefined}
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

    return (
        <>
            <Tooltip tip={t('common.login')}>
                <div
                    className='block text-xs mr-2 rounded-md border px-3 py-1 cursor-pointer whitespace-nowrap text-gray-500 hover:text-gray-900 hover:bg-gray-150 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 dark:border-slate-700 transition-colors'
                    onClick={showSignIn}
                >
                    {t('license.activate')}
                </div>
            </Tooltip>

            <Dialog open={open} onOpenChange={(open) => { if (!open) setOpen(false); }}>
                <DialogContent className="sm:max-w-[440px] p-0 gap-0 overflow-hidden dark:bg-black dark:border-slate-800" hideHeaderClose>
                    {/* Header with language switch */}
                    <div className="relative flex items-center justify-center px-6 py-5 border-b border-gray-100 dark:border-slate-800">
                        <div className="absolute right-4 top-4 flex items-center">
                            <span className="text-xs text-gray-400 dark:text-slate-500">{t('common.change_language')}</span>
                            <LanguageSwitch />
                            <button
                                onClick={() => setOpen(false)}
                                className="rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none ml-2 dark:text-slate-400 dark:hover:text-slate-200"
                            >
                                <X className="h-4 w-4" />
                                <span className="sr-only">Close</span>
                            </button>
                        </div>
                        <div className="flex flex-col items-center gap-2">
                            <div className="flex items-center justify-center w-12 h-12 rounded-full bg-primary/10">
                                {activationMode === 'auto' ? (
                                    <Globe className="w-6 h-6 text-primary" />
                                ) : (
                                    <KeyRound className="w-6 h-6 text-primary" />
                                )}
                            </div>
                            <DialogTitle className="text-lg font-semibold text-gray-900 dark:text-slate-100">
                                {t('license.activate')}
                            </DialogTitle>
                        </div>
                    </div>

                    {/* Activation mode toggle */}
                    <div className="flex items-center justify-center gap-2 px-6 pt-3">
                        <div className="flex items-center bg-gray-100 dark:bg-slate-800 rounded-lg p-0.5">
                            <button
                                className={`px-3 py-1 text-xs rounded-md transition-colors ${
                                    activationMode === 'auto'
                                        ? 'bg-white dark:bg-slate-700 text-gray-900 dark:text-slate-100 shadow-sm'
                                        : 'text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200'
                                }`}
                                onClick={() => { setError(''); setActivationMode('auto'); }}
                            >
                                {isZh ? '在线激活' : 'Online'}
                            </button>
                            <button
                                className={`px-3 py-1 text-xs rounded-md transition-colors ${
                                    activationMode === 'offline'
                                        ? 'bg-white dark:bg-slate-700 text-gray-900 dark:text-slate-100 shadow-sm'
                                        : 'text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200'
                                }`}
                                onClick={() => { setError(''); setActivationMode('offline'); }}
                            >
                                {isZh ? '离线激活' : 'Offline'}
                            </button>
                        </div>
                    </div>

                    {/* Body */}
                    <div className="px-6 py-5 space-y-4">
                        {loading && (
                            <div className='flex flex-row justify-center py-8 dark:text-slate-300'>
                                <Loader2 className="animate-spin" width={24} height={24} />
                            </div>
                        )}

                        {!loading && (
                            <>
                                <div className="text-center space-y-2">
                                <p className="text-base font-medium text-gray-800 dark:text-slate-200">
                                    {activationMode === 'auto'
                                        ? (isZh ? '输入在线许可秘钥' : 'Enter your online license key')
                                        : (isZh ? '联系客服获取许可秘钥' : 'Contact support for license key')}
                                </p>
                                <DialogDescription className="text-sm text-gray-500 dark:text-slate-400">
                                    {activationMode === 'auto'
                                        ? (isZh ? '在线激活后即可使用 Sally AI 云端模型，无需配置 API Key' : 'Activate online to use Sally AI cloud models, no API key required')
                                        : (isZh ? '离线许可秘钥需要通过邮箱、微信或 WhatsApp 私信获取，请联系我们的客服' : 'Offline license keys are obtained via email, WeChat or WhatsApp. Please contact our support team')}
                                </DialogDescription>
                                </div>

                                <div className="space-y-2">
                                    <Input
                                        placeholder={t('license.inputPlaceholder')}
                                        value={licenseKey}
                                        onChange={onValueChange}
                                        className="w-full h-10 text-sm dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700"
                                        onKeyDown={(e) => { if (e.key === 'Enter') onConfirm(); }}
                                    />
                                    {error && (
                                        <p className='text-red-500 text-xs dark:text-red-400'>
                                            {error}
                                        </p>
                                    )}
                                </div>

                                {/* {activationMode === 'auto' && (
                                    <div className="text-xs text-gray-400 text-center">
                                        {isZh ? '支持 Starter / Standard / Pro / Lite / Flex 版本' : 'Supports Starter / Standard / Pro / Lite / Flex versions'}
                                    </div>
                                )} */}
                            </>
                        )}

                        {/* Action buttons */}
                        <div className="flex flex-col sm:flex-row gap-2">
                            <Button
                                variant="default"
                                disabled={loading}
                                className="flex-1 h-10 rounded-lg text-sm font-medium"
                                onClick={onConfirm}
                            >
                                {t('license.activateNow')}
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

                        {/* Footer note */}
                        <p className="text-xs text-gray-400 dark:text-slate-500 text-center leading-relaxed">
                            {activationMode === 'auto'
                                ? t('license.footerNote')
                                : (isZh ? '还没有许可秘钥？请联系我们的客服' : 'No license key yet? Contact our support team')}
                        </p>

                        {/* Contact info */}
                        <div className="border-t border-gray-100 dark:border-slate-800 pt-3 mt-3">
                            <p className="text-xs text-gray-400 dark:text-slate-500 text-center mb-1.5">
                                {isZh ? '联系我们' : 'Contact us'}
                            </p>
                            <div className="flex items-center justify-center gap-3 text-xs text-gray-500 dark:text-slate-400">
                                <button
                                    onClick={() => openUrl(isZh ? 'https://sallybot.cn' : 'https://www.sally.bot')}
                                    className="hover:text-primary transition-colors cursor-pointer"
                                >
                                    🌐 {isZh ? '官网' : 'Website'}
                                </button>
                                <a href="mailto:sally-suite@hotmail.com" className="hover:text-primary transition-colors">
                                    📧 sally-suite@hotmail.com
                                </a>
                                {isZh ? (
                                    <span className="flex items-center gap-1">
                                        💬 微信: sally-suite
                                    </span>
                                ) : (
                                    <button onClick={() => openUrl('https://wa.me/19066504137')} className="hover:text-primary transition-colors cursor-pointer">
                                        💬 WhatsApp: 19066504137
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}