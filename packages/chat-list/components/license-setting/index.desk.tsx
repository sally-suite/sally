import React, { useContext, useEffect, useState } from 'react';
import Tooltip from '../tooltip';
import { Loader2, X, Globe } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import { getToken } from 'chat-list/local/local';
import { openUrl } from 'chat-list/utils/common';
import { UserContext } from 'chat-list/store/userContext';
import { useTranslation } from 'react-i18next';
import {Button} from 'chat-list/components/ui/button';
import LanguageSwitch from '../language-switch';
import VersionPopupCard from 'chat-list/components/version-card';
import EnterpriseServerSettings from 'chat-list/components/enterprise-server-settings/index';
import { isRemoteConfigured } from 'chat-list/local/remote';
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
    const [activationMode, setActivationMode] = useState<'auto' | 'offline' | 'enterprise'>('auto');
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
        if (isRemoteConfigured()) {
            memStore.init = true;
            return;
        }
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
            lite: '轻量版',
            flex: '灵活版',
            pro: '专业版',
            basic: '基础版',
            forever: '永久版',
        };
        return versionMap[version.toLowerCase()] || version.toUpperCase();
    };
    // While the activation dialog is open we must keep rendering it, even if
    // `user.isAuthenticated` is already true (e.g. enterprise session stored):
    // the dialog is also used to manage the enterprise server connection.
    if (user?.isAuthenticated && !open) {
        const isOnlineUser = user?.activationType === 'online';
        // Enterprise session without a Sally license (hasSallyLicense === false)
        // or empty version: show an explicit button so the dialog stays reachable
        // (previously rendered an EMPTY badge with no text).
        const showVersionBadge = Boolean(user?.version) && user?.hasSallyLicense !== false;
        if (!showVersionBadge) {
            return (
                <Tooltip tip={t('common.setting', 'Settings')}>
                    <div
                        className='block text-xs mr-2 rounded-md border px-3 py-1 cursor-pointer whitespace-nowrap text-gray-500 hover:text-gray-900 hover:bg-gray-150 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 dark:border-slate-700 transition-colors'
                        onClick={() => { setActivationMode('auto'); setOpen(true); }}
                    >
                        {user?.isRemoteAuthenticated
                            ? (isZh ? '云端已连接' : 'Cloud Connected')
                            : t('license.activate')}
                    </div>
                </Tooltip>
            );
        }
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
                    {/* Header: title + language switch, compact single row */}
                    <div className="relative flex items-center justify-center px-6 py-3 border-b border-gray-100 dark:border-slate-800">
                        <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center">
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
                            <DialogTitle className="text-base font-semibold text-gray-900 dark:text-slate-100">
                                {activationMode === 'enterprise'
                                    ? (isZh ? '企业服务器' : 'Enterprise Server')
                                    : user?.expired
                                        ? (isZh ? '您的许可已过期' : 'Your License Has Expired')
                                        : activationMode === 'auto'
                                            ? (isZh ? '激活 Sally AI 云端模型' : 'Activate Sally AI Cloud Models')
                                            : (isZh ? '离线激活' : 'Offline Activation')}
                            </DialogTitle>
                        </div>
                    </div>

                    {/* Activation / settings mode toggle */}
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
                            <button
                                className={`px-3 py-1 text-xs rounded-md transition-colors ${
                                    activationMode === 'enterprise'
                                        ? 'bg-white dark:bg-slate-700 text-gray-900 dark:text-slate-100 shadow-sm'
                                        : 'text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200'
                                }`}
                                onClick={() => { setError(''); setActivationMode('enterprise'); }}
                            >
                                {isZh ? '企业服务器' : 'Enterprise Server'}
                            </button>
                        </div>
                    </div>

                    {/* Body */}
                    <div className="px-6 py-4 space-y-3">
                        {activationMode === 'enterprise' && (
                            <EnterpriseServerSettings
                                className="rounded-lg border border-gray-100 dark:border-slate-800 px-4 py-3"
                                onAuthChange={() => setOpen(false)}
                            />
                        )}
                        {loading && activationMode !== 'enterprise' && (
                            <div className='flex flex-row justify-center py-8 dark:text-slate-300'>
                                <Loader2 className="animate-spin" width={24} height={24} />
                            </div>
                        )}

                        {!loading && activationMode !== 'enterprise' && (
                            <>
                                <DialogDescription className="text-sm text-gray-500 dark:text-slate-400 text-center">
                                    {user?.expired
                                        ? (isZh ? '您的许可秘钥已过期，请前往官网获取新秘钥后重新激活' : 'Your license key has expired. Please get a new key from our website and re-activate.')
                                        : activationMode === 'auto'
                                            ? (isZh ? '激活后即可使用 Sally AI 云端模型，无需配置 API Key' : 'Activate to use Sally AI cloud models, no API key required')
                                            : (isZh ? '使用离线秘钥激活，秘钥需在官网个人后台获取' : 'Activate with an offline license key, obtained from your account console on our website')}
                                </DialogDescription>

                                {/* Steps guide */}
                                <div className="rounded-lg bg-gray-50 dark:bg-slate-900 border border-gray-100 dark:border-slate-800 px-4 py-3 space-y-2">
                                    <p className="text-xs font-medium text-gray-700 dark:text-slate-300">
                                        {isZh ? '获取秘钥只需三步：' : 'Get your license key in 3 steps:'}
                                    </p>
                                    <ol className="text-xs text-gray-500 dark:text-slate-400 space-y-1 list-none">
                                        <li>
                                            <span className="font-medium text-gray-700 dark:text-slate-300">1.</span>{' '}
                                            {isZh ? '点击下方按钮，前往官网注册/登录' : 'Click the button below to sign up / log in on our website'}
                                        </li>
                                        <li>
                                            <span className="font-medium text-gray-700 dark:text-slate-300">2.</span>{' '}
                                            {activationMode === 'auto'
                                                ? (isZh ? '在个人后台「秘钥管理」中复制**上方**的在线激活秘钥' : 'Copy the online license key (the top one) from the console')
                                                : (isZh ? '在个人后台「秘钥管理」中复制**下方**的离线激活秘钥' : 'Copy the offline license key (the bottom one) from the console')}
                                        </li>
                                        <li>
                                            <span className="font-medium text-gray-700 dark:text-slate-300">3.</span>{' '}
                                            {isZh ? '将秘钥粘贴到下方输入框，点击「立即激活」' : 'Paste the key below and click "Activate Now"'}
                                        </li>
                                    </ol>
                                    {activationMode === 'offline' && (
                                        <p className="text-xs text-gray-500 dark:text-slate-400 leading-relaxed">
                                            {isZh
                                                ? '后台暂无离线秘钥？请发邮件至 sally-suite@hotmail.com 申请开通。'
                                                : 'No offline key in your console yet? Email sally-suite@hotmail.com to request one.'}
                                        </p>
                                    )}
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
                                        ? (isZh ? '前往官网续订并获取新秘钥' : 'Renew on our website')
                                        : (isZh ? '前往官网登录并获取秘钥' : 'Go to website to get a license key')}
                                </Button>

                                <div className="space-y-2">
                                    <Input
                                        placeholder={t('license.inputPlaceholder')}
                                        value={licenseKey}
                                        onChange={onValueChange}
                                        className="w-full h-10 text-sm dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700"
                                        onKeyDown={(e) => { if (e.key === 'Enter') onConfirm(); }}
                                    />
                                    {error && (
                                        <div className='space-y-1'>
                                            <p className='text-red-500 text-xs dark:text-red-400'>
                                                {error}
                                            </p>
                                            <p className='text-xs text-gray-500 dark:text-slate-400'>
                                                {activationMode === 'auto'
                                                    ? (isZh ? '秘钥无效或已过期？' : 'Key invalid or expired?')
                                                    : (isZh ? '离线秘钥无效？' : 'Offline key invalid?')}{' '}
                                                <span
                                                className='text-primary cursor-pointer hover:underline'
                                                onClick={() => openUrl(isZh ? 'https://sallybot.cn' : 'https://www.sally.bot')}
                                            >
                                                {isZh ? '前往官网查看或重新获取 →' : 'Go to the website to check or get a new one →'}
                                                </span>
                                            </p>
                                        </div>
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
                        {activationMode !== 'enterprise' && (
                        <div className="flex flex-col sm:flex-row gap-2">
                            <Button
                                variant="default"
                                disabled={loading}
                                className="flex-1 h-10 rounded-lg text-sm font-medium"
                                onClick={onConfirm}
                            >
                                {user?.expired
                                    ? (isZh ? '重新激活' : 'Re-Activate')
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
                        )}

                        {/* Contact info (single compact line) */}
                        {activationMode !== 'enterprise' && (
                        <div className="border-t border-gray-100 dark:border-slate-800 pt-2 mt-1 flex items-center justify-center gap-3 text-xs text-gray-400 dark:text-slate-500">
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
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}