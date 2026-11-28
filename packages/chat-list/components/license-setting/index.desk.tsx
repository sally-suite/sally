import React, { useContext, useEffect, useState } from 'react';
import Tooltip from '../tooltip';
import { Loader2, X, Globe, HardDrive, Cloud, Building2 } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import { openUrl } from 'chat-list/utils/common';
import { UserContext } from 'chat-list/store/userContext';
import { useTranslation } from 'react-i18next';
import { Button } from 'chat-list/components/ui/button';
import LanguageSwitch from '../language-switch';
import VersionPopupCard from 'chat-list/components/version-card';
import EnterpriseServerSettings from 'chat-list/components/enterprise-server-settings/index';
import { Switch } from 'chat-list/components/ui/switch';
import request from 'chat-list/utils/request';
import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogDescription,
} from "chat-list/components/ui/dialog";

type ConnectionTab = 'local' | 'sally' | 'enterprise';

interface RelayStatus {
    enabled: boolean;
    deviceId: string;
    deviceName: string;
    tunnels: Array<{ sourceId: string; label: string; status: string; lastError?: string }>;
}

/**
 * 「允许移动端控制」（docs 第 6.2 节安全开关）：开启后桌面端主动出站 WSS 连接
 * 企业服 /relay 注册本机为受控设备，手机端/企业端 Web 即可经中继访问本机。
 * 默认关闭，关闭时隧道全部断开，不影响现有单机使用。
 */
function RelayTunnelSettings({ isZh }: { isZh: boolean }) {
    const [status, setStatus] = useState<RelayStatus | null>(null);
    const [saving, setSaving] = useState(false);

    const load = async () => {
        try {
            const res: any = await request.get('/api/relay/status', { useLocalScope: true } as any);
            if (res) setStatus(res);
        } catch (e) {
            console.error('failed to load relay status', e);
        }
    };

    useEffect(() => { void load(); }, []);

    const toggleEnabled = async (enabled: boolean) => {
        setSaving(true);
        try {
            const res: any = await request.post('/api/relay/enabled', { enabled }, { useLocalScope: true } as any);
            if (res) setStatus(res);
        } catch (e) {
            console.error('failed to toggle relay', e);
        } finally {
            setSaving(false);
        }
    };

    const online = (status?.tunnels || []).filter((t) => t.status === 'online').length;
    const connectedEnterprise = (status?.tunnels || []).length > 0;

    return (
        <div className="rounded-lg border border-gray-100 dark:border-border px-4 py-3 space-y-2">
            <div className="flex items-center justify-between">
                <div className="text-sm font-medium text-gray-900 dark:text-foreground">
                    {isZh ? '允许移动端控制' : 'Allow Mobile Control'}
                </div>
                <Switch
                    checked={!!status?.enabled}
                    disabled={saving || !status}
                    onCheckedChange={(checked) => void toggleEnabled(checked)}
                />
            </div>
            <div className="text-xs text-gray-500 dark:text-muted-foreground leading-relaxed">
                {isZh
                    ? '开启后本机将主动连接企业服务器并注册为受控设备，同一企业账号的手机端与企业端网页可远程访问本机项目。默认关闭。'
                    : 'When enabled, this machine connects outbound to the enterprise server as a controlled device; mobile and enterprise web clients under the same account can access its projects remotely. Off by default.'}
            </div>
            {status?.enabled && (
                <div className="text-xs text-gray-500 dark:text-muted-foreground">
                    {connectedEnterprise
                        ? (isZh
                            ? `已连接企业服务器，${online}/${status.tunnels.length} 条通道在线（设备名：${status.deviceName}）`
                            : `Connected, ${online}/${status.tunnels.length} tunnel(s) online (device: ${status.deviceName})`)
                        : (isZh ? '尚未连接企业服务器：请先在上方连接企业服务器。' : 'No enterprise server connected yet.')}
                </div>
            )}
        </div>
    );
}

export default function LicenseSetting() {
    const { user, checkLicense, checkLicenseOnline, openLogin: open, setOpenLogin: setOpen } = useContext(UserContext);
    const [tab, setTab] = useState<ConnectionTab>('local');
    const [licenseKey, setLicenseKey] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [showVersionCard, setShowVersionCard] = useState(false);
    const { t, i18n } = useTranslation('base');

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
                <Tooltip tip={isZh ? '已连接企业服务器' : 'Connected to enterprise server'}>
                    <div
                        className='block text-xs mr-2 rounded-md border px-3 py-1 cursor-pointer whitespace-nowrap text-gray-500 hover:text-gray-900 hover:bg-gray-150 dark:text-muted-foreground dark:hover:text-foreground dark:hover:bg-accent dark:border-border transition-colors'
                        onClick={() => openDialog('enterprise')}
                    >
                        <Building2 className='w-3 h-3 inline mr-1 -mt-[2px] text-emerald-500' />
                        {isZh ? '企业端已连接' : 'Enterprise Connected'}
                    </div>
                </Tooltip>
            );
        }
        return (
            <Tooltip tip={isZh ? '连接' : 'Connect'}>
                <div
                    className='block text-xs mr-2 rounded-md border px-3 py-1 cursor-pointer whitespace-nowrap text-gray-500 hover:text-gray-900 hover:bg-gray-150 dark:text-muted-foreground dark:hover:text-foreground dark:hover:bg-accent dark:border-border transition-colors'
                    onClick={() => openDialog('local')}
                >
                    <HardDrive className='w-3 h-3 inline mr-1 -mt-[2px]' />
                    {isZh ? '本地模式' : 'Local Mode'}
                </div>
            </Tooltip>
        );
    })();

    return (
        <>
            {statusBadge}

            <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) setOpen(false); }}>
                <DialogContent className="sm:max-w-[440px] p-0 gap-0 overflow-hidden dark:bg-card dark:border-border" hideHeaderClose>
                    {/* Header: title + language switch, compact single row */}
                    <div className="relative flex items-center justify-center px-6 py-3 border-b border-gray-100 dark:border-border">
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
                            {isZh ? '连接管理' : 'Connections'}
                        </DialogTitle>
                    </div>

                    {/* Connection tab toggle */}
                    <div className="flex items-center justify-center gap-2 px-6 pt-3">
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
                                {isZh ? '本地模式' : 'Local'}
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
                                {isZh ? 'Sally 云端' : 'Sally Cloud'}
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
                                {isZh ? '企业服务器' : 'Enterprise Server'}
                            </button>
                        </div>
                    </div>

                    {/* Body */}
                    <div className="px-6 py-4 space-y-3">
                        {tab === 'enterprise' && (
                            <>
                                <EnterpriseServerSettings
                                    className="rounded-lg border border-gray-100 dark:border-border px-4 py-3"
                                    onAuthChange={() => setOpen(false)}
                                />
                                <RelayTunnelSettings isZh={isZh} />
                            </>
                        )}

                        {tab === 'local' && (
                            <>
                                <DialogDescription className="text-sm text-gray-500 dark:text-muted-foreground text-center">
                                    {isZh
                                        ? '已可离线使用。配置自有模型的 API Key 后即可直接对话，无需激活。'
                                        : 'Ready to use offline. Configure your own model API key to start chatting — no activation required.'}
                                </DialogDescription>
                                <Button
                                    variant="default"
                                    className="w-full h-10 rounded-lg text-sm font-medium"
                                    onClick={() => {
                                        setOpen(false);
                                        window.location.href = '/admin';
                                    }}
                                >
                                    {isZh ? '打开本地设置' : 'Open Local Settings'}
                                </Button>
                                <div className="border-t border-gray-100 dark:border-border pt-3 text-xs text-gray-500 dark:text-muted-foreground space-y-2">
                                    <p>{isZh ? '也可以选择连接：' : 'You can also connect to:'}</p>
                                    <p>
                                        <Cloud className='w-3 h-3 inline mr-1 -mt-[1px]' />
                                        {isZh ? 'Sally 云端 — 激活后无需配置 API Key 即可使用云端模型' : 'Sally Cloud — use cloud models without configuring an API key'}
                                    </p>
                                    <p>
                                        <Building2 className='w-3 h-3 inline mr-1 -mt-[1px]' />
                                        {isZh ? '企业服务器 — 连接内部部署的Sally企业版' : 'Enterprise Server — connect to your self-hosted Sally Enterprise'}
                                    </p>
                                    <p className="text-gray-400 dark:text-muted-foreground">
                                        {isZh ? '注意：企业端连接与 Sally 激活互斥，连接一方会断开另一方。' : 'Note: the enterprise connection and Sally activation are mutually exclusive.'}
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
                                                ? (isZh ? '您的许可秘钥已过期，请前往官网获取新秘钥后重新激活' : 'Your license key has expired. Please get a new key from our website and re-activate.')
                                                : (isZh ? '激活后即可使用 Sally AI 云端模型，无需配置 API Key' : 'Activate to use Sally AI cloud models, no API key required')}
                                        </DialogDescription>

                                        {/* Steps guide */}
                                        <div className="rounded-lg bg-gray-50 dark:bg-card border border-gray-100 dark:border-border px-4 py-3 space-y-2">
                                            <p className="text-xs font-medium text-gray-700 dark:text-foreground">
                                                {isZh ? '获取秘钥只需三步：' : 'Get your license key in 3 steps:'}
                                            </p>
                                            <ol className="text-xs text-gray-500 dark:text-muted-foreground space-y-1 list-none">
                                                <li>
                                                    <span className="font-medium text-gray-700 dark:text-foreground">1.</span>{' '}
                                                    {isZh ? '点击下方按钮，前往官网注册/登录' : 'Click the button below to sign up / log in on our website'}
                                                </li>
                                                <li>
                                                    <span className="font-medium text-gray-700 dark:text-foreground">2.</span>{' '}
                                                    {isZh ? '在个人后台「秘钥管理」中复制在线或离线激活秘钥' : 'Copy the online or offline license key from the console'}
                                                </li>
                                                <li>
                                                    <span className="font-medium text-gray-700 dark:text-foreground">3.</span>{' '}
                                                    {isZh ? '将秘钥粘贴到下方输入框，点击「立即激活」' : 'Paste the key below and click "Activate Now"'}
                                                </li>
                                            </ol>
                                            <p className="text-xs text-gray-500 dark:text-muted-foreground leading-relaxed">
                                                {isZh
                                                    ? '后台暂无离线秘钥？请发邮件至 sally-suite@hotmail.com 申请开通。'
                                                    : 'No offline key in your console yet? Email sally-suite@hotmail.com to request one.'}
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
                                                ? (isZh ? '前往官网续订并获取新秘钥' : 'Renew on our website')
                                                : (isZh ? '前往官网登录并获取秘钥' : 'Go to website to get a license key')}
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
                                                        {isZh ? '秘钥无效或已过期？' : 'Key invalid or expired?'}{' '}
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

                                        {/* Action buttons */}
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

                                        {/* Contact info (single compact line) */}
                                        <div className="border-t border-gray-100 dark:border-border pt-2 mt-1 flex items-center justify-center gap-3 text-xs text-gray-400 dark:text-muted-foreground">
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
