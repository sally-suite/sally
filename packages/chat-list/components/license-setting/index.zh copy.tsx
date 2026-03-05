import React, { useContext, useEffect, useState } from 'react';
import Modal from 'chat-list/components/modal';
import Tooltip from '../tooltip';
import { Loader2, Smartphone, Key } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import { getToken } from 'chat-list/local/local';
// import userApi from '@api/user'
import { UserContext } from 'chat-list/store/userContext';
import { useTranslation } from 'react-i18next';
import docApi from '@api/doc';
import Button from '../button';
import { cn } from 'chat-list/lib/utils';
import Loading from '../loading';
import PriceCard from 'chat-list/components/price-card';
import { openUrl } from 'chat-list/utils';

const memStore = {
    init: false
};

type LoginMode = 'phone' | 'license';

export default function LicenseSetting({ className = '' }: { className?: string }) {
    const { loading: authLoading, user, checkLicense, openLogin: open, setOpenLogin: setOpen, signOut } = useContext(UserContext);
    // const [open, setOpen] = useState(false);
    const [licenseKey, setLicenseKey] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const { t } = useTranslation('base');
    
    // Phone login states
    const [loginMode, setLoginMode] = useState<LoginMode>('phone');
    const [phone, setPhone] = useState('');
    const [code, setCode] = useState('');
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
            const host = window.location.hostname;
            const response = await fetch(`https://${host}/api/auth/sms/send`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phone })
            });

            if (response.ok) {
                setCountdown(60);
            } else {
                const errorData = await response.json();
                setPhoneError(errorData.error || '发送验证码失败');
            }
        } catch (e) {
            console.error(e);
            setPhoneError('发送验证码出错');
        } finally {
            setSending(false);
        }
    };
    
    const handlePhoneLogin = async () => {
        if (!phone || !code) return;

        setPhoneError('');
        setPhoneLoginLoading(true);
        try {
            const host = window.location.hostname;
            const response = await fetch(`https://${host}/api/auth/callback/credentials`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phone, code })
            });

            if (response.ok) {
                const data = await response.json();
                // Assuming the API returns a license key or token
                if (data.licenseKey || data.token) {
                    await checkLicense(data.licenseKey || data.token);
                    setOpen(false);
                } else {
                    setPhoneError('登录失败，请重试');
                }
            } else {
                const errorData = await response.json();
                setPhoneError(errorData.error || '登录失败');
            }
        } catch (e) {
            console.error(e);
            setPhoneError('登录出错');
        } finally {
            setPhoneLoginLoading(false);
        }
    };

    const onValueChange = (e: any) => {
        setLicenseKey(e.target.value);
    };
    const signInBy = async (platfrom: 'azure-ad' | 'google') => {

        const host = window.location.hostname;
        setOpen(false);
        docApi.openDialog(`https://${host}/auth/add-on/callback/target?platform=${platfrom}`, {}, async (message) => {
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
            // appendMsg(buildChatMessage(<CardLicense />, 'card', 'assistant'))
        }
    };

    const onSignOut = async () => {
        await signOut();
        // Reset phone login states
        setPhone('');
        setCode('');
        setCountdown(0);
        setPhoneError('');
    }

    useEffect(() => {
        if (!authLoading) {
            checkKey();
        }
    }, [authLoading]);


    if (!user?.isAuthenticated && authLoading) {
        return (
            <Loading className='h-6 w-6' />
        );
    }

    if (user?.isAuthenticated) {
        return (
            <PriceCard onSignOut={onSignOut} />
        );
    }

    return (
        <>
            <Tooltip tip={t('common.login')}>
                <div className={cn('block text-xs rounded-full border px-2 cursor-pointer whitespace-nowrap', className)} onClick={showSignIn}>
                    {t('common.login')}
                </div>
            </Tooltip>
            <Modal 
                title={
                    <div className="flex items-center justify-between w-full pr-8">
                        <span>{t('common.login')}</span>
                        <div className="flex items-center gap-2 text-sm">
                            <button
                                onClick={() => setLoginMode('phone')}
                                className={cn(
                                    "flex items-center gap-1 px-3 py-1 rounded-md transition-colors",
                                    loginMode === 'phone' 
                                        ? "bg-blue-500 text-white" 
                                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                                )}
                            >
                                <Smartphone size={14} />
                                手机号登录
                            </button>
                            <button
                                onClick={() => setLoginMode('license')}
                                className={cn(
                                    "flex items-center gap-1 px-3 py-1 rounded-md transition-colors",
                                    loginMode === 'license' 
                                        ? "bg-blue-500 text-white" 
                                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                                )}
                            >
                                <Key size={14} />
                                秘钥登录
                            </button>
                        </div>
                    </div>
                }
                open={open}
                showConfirm={false}
                showClose={false}
                confirmText={t('common.confirm')}
                onClose={() => {
                    setOpen(false);
                }}
            >
                {
                    loading && (
                        <div className='flex flex-row justify-center'>
                            <Loader2 className="ml-1 rotate" width={16} height={16} />
                        </div>
                    )
                }

                {loginMode === 'phone' ? (
                    <div className="grid gap-4 py-4 px-2">
                        <div className="flex flex-col space-y-2">
                            <Input
                                placeholder="请输入手机号"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                type="tel"
                            />
                        </div>

                        <div className="flex space-x-2">
                            <Input
                                placeholder="请输入验证码"
                                value={code}
                                onChange={(e) => setCode(e.target.value)}
                            />
                            <Button
                                variant="outline"
                                onClick={handleSendCode}
                                disabled={!phone || countdown > 0 || sending || phoneLoginLoading}
                                className="w-32 shrink-0"
                            >
                                {sending ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : countdown > 0 ? (
                                    `${countdown}s`
                                ) : (
                                    "获取验证码"
                                )}
                            </Button>
                        </div>

                        <Button
                            className="w-full mt-4"
                            onClick={handlePhoneLogin}
                            disabled={phoneLoginLoading || !phone || !code}
                        >
                            {phoneLoginLoading ? (
                                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                            ) : null}
                            登录 / 注册
                        </Button>

                        {phoneError && (
                            <p className='p-1 text-red-500 text-sm'>
                                {phoneError}
                            </p>
                        )}
                    </div>
                ) : (
                    <>
                        <div className="grid gap-4 py-4 px-2">
                            <Button
                                variant={"outline"}
                                disabled={loading}
                                className=" rounded-sm sm:w-full"
                                onClick={signInBy.bind(null, 'azure-ad')}
                            >
                                <img
                                    className=' h-6 w-6'
                                    src="https://www.sally.bot/image/microsoft-48.png"
                                    alt="microsoft"
                                />
                                <span className="ml-5  w-32">{t('common.login_with_microsoft')}</span>
                            </Button>
                        </div>

                        <hr />
                        {
                            !loading && (
                                <div className="p-1">
                                    <Input placeholder={t('common.license.input_placeholder')} value={licenseKey} onChange={onValueChange} />
                                    {
                                        error && (
                                            <p className='p-1 text-red-500'>
                                                {error}
                                            </p>
                                        )
                                    }

                                </div>
                            )
                        }
                        <div>
                            <Button
                                variant={"outline"}
                                disabled={loading}
                                className=" rounded-sm sm:w-full"
                                onClick={onConfirm}
                            >
                                <span>{t('common.login_with_license_key')}</span>
                            </Button>
                        </div>
                        <p className="px-1 text-sm">
                            您可以在我们的网站上注册以获取 <b>许可证密钥</b> ，<a className='text-blue-700 underline' 
                            target='_blank' 
                            href='javascript:void(0)' 
                            onClick={(e)=>{
                                e.preventDefault();
                                openUrl('https://sallybot.cn');
                            }} 
                            rel='noreferrer'>立即注册(https://sallybot.cn) 🚀</a>.
                        </p>
                    </>
                )}
            </Modal>
        </>
    );
}