import React, { useContext, useEffect, useState } from 'react';
import Modal from 'chat-list/components/modal';
import Tooltip from '../tooltip';
import { Loader2, Smartphone, Key, Mail, Sparkles } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import { getToken } from 'chat-list/local/local';
import { UserContext } from 'chat-list/store/userContext';
import { useTranslation } from 'react-i18next';
import docApi from '@api/doc';
import Button from '../button';
import { cn } from 'chat-list/lib/utils';
import Loading from '../loading';
import PriceCard from 'chat-list/components/price-card';
import { openUrl } from 'chat-list/utils';
import { sendSms, verifySms } from 'chat-list/service/auth';

const memStore = {
    init: false
};

type LoginMode = 'phone' | 'license';

export default function LicenseSetting({ className = '' }: { className?: string }) {
    const { loading: authLoading, user, checkLicense, openLogin: open, setOpenLogin: setOpen, signOut } = useContext(UserContext);
    const [licenseKey, setLicenseKey] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const { t } = useTranslation('base');

    // Phone login states
    const [loginMode, setLoginMode] = useState<LoginMode>('phone');
    const [phone, setPhone] = useState('');
    const [code, setCode] = useState('');
    const [inviteCode, setInviteCode] = useState('');
    const [sending, setSending] = useState(false);
    const [countdown, setCountdown] = useState(0);
    const [phoneLoginLoading, setPhoneLoginLoading] = useState(false);
    const [phoneError, setPhoneError] = useState('');

    useEffect(() => {
        let timer: NodeJS.Timeout;
        if (countdown > 0) {
            timer = setInterval(() => {
                setCountdown((prev) => prev - 1);
            }, 1000);
        }
        return () => clearInterval(timer);
    }, [countdown]);

    const onConfirm = async () => {
        try {
            setError('');
            await checkLicense(licenseKey);
            setOpen(false);
        } catch (e) {
            setError(e.message);
        }
    };

    const handleSendCode = async () => {
        if (!phone || countdown > 0) return;

        setPhoneError('');
        setSending(true);
        try {
            await sendSms(phone);
            setCountdown(60);
        } catch (e) {
            console.error(e);
            setPhoneError(e.message || '发送验证码失败');
        } finally {
            setSending(false);
        }
    };

    const handlePhoneLogin = async () => {
        if (!phone || !code) return;

        setPhoneError('');
        setPhoneLoginLoading(true);
        try {
            const licenseKey = await verifySms(phone, code, inviteCode || undefined);
            if (licenseKey) {
                await checkLicense(licenseKey);
                setOpen(false);
            } else {
                setPhoneError('登录失败，请重试');
            }
        } catch (e) {
            console.error(e);
            setPhoneError(e.message || '登录失败');
        } finally {
            setPhoneLoginLoading(false);
        }
    };

    const onValueChange = (e: any) => {
        setLicenseKey(e.target.value);
    };

    const signInBy = async (platform: 'azure-ad' | 'google') => {
        const host = window.location.hostname;
        setOpen(false);
        docApi.openDialog(`https://${host}/auth/add-on/callback/target?platform=${platform}`, {}, async (message) => {
            const res = JSON.parse(message);
            const licenseKey = res.key;
            await checkLicense(licenseKey);
            setOpen(false);
        });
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

    const onSignOut = async () => {
        await signOut();
        setPhone('');
        setCode('');
        setInviteCode('');
        setCountdown(0);
        setPhoneError('');
    }

    useEffect(() => {
        if (!authLoading) {
            checkKey();
        }
    }, [authLoading]);

    if (!user?.isAuthenticated && authLoading) {
        return <Loading className='h-6 w-6' />;
    }

    if (user?.isAuthenticated) {
        return <PriceCard onSignOut={onSignOut} />;
    }

    return (
        <>
            <Tooltip tip={t('common.login')}>
                <div
                    className={cn(
                        'block text-xs rounded-full border px-3 py-1.5 cursor-pointer whitespace-nowrap hover:bg-gray-50 transition-colors',
                        className
                    )}
                    onClick={showSignIn}
                >
                    {t('common.login')}
                </div>
            </Tooltip>

            <Modal
                title={t('common.login')}
                open={open}
                showConfirm={false}
                showClose={false}
                onClose={() => setOpen(false)}
                className="sm:max-w-md"
            >

                {/* 内容区域 */}
                <div className="px-6 pb-6">
                    {loading && (
                        <div className='flex justify-center py-8'>
                            <Loader2 className="animate-spin text-primary" width={24} height={24} />
                        </div>
                    )}

                    {loginMode === 'phone' ? (
                        <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
                            {/* 手机号输入 */}
                            <div className="space-y-1.5">
                                {/* <label className="text-xs font-medium text-gray-500 ml-1">手机号码</label> */}
                                <div className="relative">
                                    <Smartphone className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                                    <Input
                                        placeholder="请输入手机号"
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                        type="tel"
                                        className="pl-10 h-11 bg-gray-50/50 border-gray-200 focus:bg-white transition-colors"
                                    />
                                </div>
                            </div>

                            {/* 验证码输入 */}
                            <div className="space-y-1.5">
                                {/* <label className="text-xs font-medium text-gray-500 ml-1">验证码</label> */}
                                <div className="flex gap-3">
                                    <div className="relative flex-1">
                                        {/* <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} /> */}
                                        <Input
                                            placeholder="请输入验证码"
                                            value={code}
                                            onChange={(e) => setCode(e.target.value)}
                                            className="h-11 bg-gray-50/50 border-gray-200 focus:bg-white transition-colors"
                                        />
                                    </div>
                                    <Button
                                        variant="outline"
                                        onClick={handleSendCode}
                                        loading={sending}
                                        disabled={!phone || countdown > 0 || sending || phoneLoginLoading}
                                        className={cn(
                                            "w-28 h-11 shrink-0 font-medium transition-all",
                                            countdown > 0
                                                ? "bg-gray-100 text-gray-500"
                                                : "bg-primary/10 text-primary border-primary/20 hover:bg-primary/20 hover:text-primary/80"
                                        )}
                                    >
                                        {countdown > 0 ? (`${countdown}s`) : ("获取验证码")}
                                    </Button>
                                </div>
                            </div>

                            {/* 邀请码输入 */}
                            <div className="space-y-1.5">
                                {/* <label className="text-xs font-medium text-gray-500 ml-1">邀请码（可选）</label> */}
                                <div className="relative">
                                    <Input
                                        placeholder="请输入邀请码（可选）"
                                        value={inviteCode}
                                        onChange={(e) => setInviteCode(e.target.value)}
                                        className="h-11 bg-gray-50/50 border-gray-200 focus:bg-white transition-colors"
                                    />
                                </div>
                            </div>

                            {/* 错误提示 */}
                            {phoneError && (
                                <div className="flex items-center gap-2 text-red-500 text-sm bg-red-50 p-3 rounded-lg">
                                    <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                    {phoneError}
                                </div>
                            )}

                            {/* 登录按钮 */}
                            <Button
                                className="w-full h-11 mt-6 bg-gradient-to-r from-primary to-primary hover:from-primary/90 hover:to-primary/90 text-white font-medium shadow-lg shadow-primary/25 transition-all hover:shadow-xl hover:shadow-primary/30 active:scale-[0.98]"
                                onClick={handlePhoneLogin}
                                disabled={phoneLoginLoading || !phone || !code}
                            >
                                登录 / 注册
                            </Button>

                            <div className="flex justify-between items-center text-xs mt-4">
                                <span className="text-gray-400">未注册手机号验证后将自动创建账户</span>
                                <span
                                    className="text-primary cursor-pointer hover:underline"
                                    onClick={() => setLoginMode('license')}
                                >
                                    使用密钥登录
                                </span>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-4 animate-in fade-in slide-in-from-left-4 duration-300">
                            {/* License Key 输入 */}
                            {!loading && (
                                <div className="space-y-1.5">
                                    <Input
                                        placeholder={t('common.license.input_placeholder')}
                                        value={licenseKey}
                                        onChange={onValueChange}
                                        className="h-11 bg-gray-50/50 border-gray-200 focus:bg-white font-mono text-sm tracking-wide"
                                    />
                                    {error && (
                                        <div className="flex items-center gap-2 text-red-500 text-sm bg-red-50 p-3 rounded-lg mt-2">
                                            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                            {error}
                                        </div>
                                    )}
                                </div>
                            )}

                            <Button
                                variant="outline"
                                disabled={loading || !licenseKey}
                                className="w-full h-11 font-medium hover:bg-gray-50 transition-all disabled:opacity-50"
                                onClick={onConfirm}
                            >
                                <Key size={16} className="mr-2 text-gray-500" />
                                {t('common.login_with_license_key')}
                            </Button>

                            <div className="flex justify-start text-xs mt-2">
                                <span
                                    className="text-primary cursor-pointer hover:underline"
                                    onClick={() => setLoginMode('phone')}
                                >
                                    使用手机号登录
                                </span>
                            </div>

                            {/* 注册提示 */}
                            <div className="flex items-start gap-2 p-3 bg-gradient-to-r from-primary/10 to-primary/5 rounded-lg border border-primary/10">
                                <Sparkles size={16} className="text-primary mt-0.5 shrink-0" />
                                <p className="text-sm text-primary leading-relaxed">
                                    还没有许可证密钥？
                                    <a
                                        className='font-semibold underline decoration-2 underline-offset-2 hover:text-primary/80 transition-colors ml-1'
                                        href='https://sallybot.cn'
                                        onClick={(e) => {
                                            e.preventDefault();
                                            openUrl('https://sallybot.cn');
                                        }}
                                    >
                                        立即注册
                                    </a>
                                </p>
                            </div>
                        </div>
                    )}
                </div>
            </Modal>
        </>
    );
}