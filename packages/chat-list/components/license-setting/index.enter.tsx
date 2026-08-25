import React, { useEffect, useState } from 'react';
import Modal from 'chat-list/components/modal';
import Tooltip from '../tooltip';
import { Loader2, Mail, Lock, User, LogIn, UserPlus, LogOut, ChevronUp } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from 'chat-list/components/ui/dropdown-menu';
import { getLastAccount, getLocalStore, getToken, setLastAccount, setToken } from 'chat-list/local/local';
import { isRegisterEnabled, loginByEmail, registerByEmail } from 'chat-list/service/auth';
import useUserState from 'chat-list/hook/useUserState';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
import Button from '../button';
import PriceCard from '../price-card';

const memStore = {
    init: false
};

type AuthMode = 'login' | 'register';

/**
 * Enterprise / self-hosted build login modal.
 *
 * Unlike the C-end (license key) build, the enterprise server authenticates
 * with an email + password via POST /auth/login, and optionally supports
 * self-registration via POST /auth/register.
 *
 * NOTE: this file must be picked up by the enterprise build's webpack
 * `resolve.extensions` (e.g. ['.enter.tsx', '.enter.ts', ...]) so that
 * `import LicenseSetting from 'chat-list/components/license-setting'`
 * resolves to index.enter.tsx for the enterprise bundle.
 */
export default function LicenseSetting({ className = '' }: { className?: string }) {
    const { user, loading: authLoading, checkUserState, openLogin: open, setOpenLogin: setOpen, signOut } = useUserState();
    const [mode, setMode] = useState<AuthMode>('login');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [name, setName] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [registerEnabled, setRegisterEnabled] = useState(true);
    const { t } = useTranslation('base');

    const checkKey = async () => {
        const token = await getToken();
        if (!token) {
            await initUser();
            setOpen(true);
        }
        try {
            setRegisterEnabled(await isRegisterEnabled());
        } catch (e) {
            setRegisterEnabled(false);
        }
    };

    const initUser = async () => {
        const user = await getLocalStore('user-info');
        if (!user) {
            return;
        }
        setEmail(user.id);
        setName(user.name)
    }

    useEffect(() => {
        if (!authLoading) {
            checkKey();
        }
    }, [authLoading]);

    const reset = () => {
        setError('');
        setEmail('');
        setPassword('');
        setName('');
    };

    const switchMode = (m: AuthMode) => {
        setMode(m);
        setError('');
    };

    const doLogin = async () => {
        if (!email || !password) {
            setError(t('common.enter.invalid_input'));
            return;
        }
        setError('');
        setLoading(true);
        try {
            const token = await loginByEmail(email, password);
            await setToken(token);
            await checkUserState();
            setOpen(false);
        } catch (e) {
            setError(e.message || t('common.enter.invalid_input'));
        } finally {
            setLoading(false);
        }
    };

    const doRegister = async () => {
        if (!email || !password) {
            setError(t('common.enter.invalid_input'));
            return;
        }
        if (typeof password !== 'string' || password.length < 6) {
            setError(t('common.enter.error_password_length'));
            return;
        }
        setError('');
        setLoading(true);
        try {
            await registerByEmail(email, password, name || undefined);
            // Auto sign-in after successful registration.
            const token = await loginByEmail(email, password);
            await setToken(token);
            await checkUserState();
            setOpen(false);
        } catch (e) {
            setError(e.message || t('common.enter.register_failed'));
        } finally {
            setLoading(false);
        }
    };

    const onSignOut = async () => {
        if (!getLastAccount()) {
            setLastAccount(user.email);
        }
        await signOut();
        reset();
    };

    const showSignIn = () => {
        reset();
        setOpen(true);
    };

    if (user?.isAuthenticated) {
        return (
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <div className='text-xs rounded-full border py-[2px] px-2 cursor-pointer select-none flex items-center gap-1'>
                        <span>{t('common.sign_in', '已登录')}</span>
                        <ChevronUp width={12} height={12} />
                    </div>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="end" className="w-32">
                    <DropdownMenuItem
                        className="cursor-pointer"
                        onSelect={() => onSignOut()}
                    >
                        <LogOut width={14} height={14} className="mr-2" />
                        {t('common.sign_out', '退出登录')}
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        )
    }

    const isLogin = mode === 'login';

    return (
        <>
            <Tooltip tip={t('common.login')}>
                <div className={cn('block text-xs rounded-full border py-[2px] px-2 cursor-pointer whitespace-nowrap', className)} onClick={showSignIn}>
                    {t('common.login')}
                </div>
            </Tooltip>
            <Modal
                className='w-[280px] md:w-[280px]'
                title={isLogin ? t('common.enter.login') : t('common.enter.register')} open={open}
                showConfirm={false}
                showClose={false}
                onConfirm={isLogin ? doLogin : doRegister}
                confirmText={isLogin ? t('common.enter.sign_in') : t('common.enter.sign_up')}
                onClose={() => {
                    setOpen(false);
                }}
            >
                <div className="p-1 space-y-3">
                    {
                        loading && (
                            <div className='flex flex-row justify-center py-4'>
                                <Loader2 className="ml-1 rotate" width={16} height={16} />
                            </div>
                        )
                    }

                    {
                        !loading && (
                            <div className="space-y-2">
                                {
                                    isLogin && (
                                        <>
                                            <div className="flex items-center gap-2">
                                                <Mail width={16} height={16} className="text-gray-400 shrink-0" />
                                                <Input placeholder={t('common.enter.email_placeholder')} value={email}
                                                    onChange={(e) => setEmail(e.target.value)}
                                                    autoComplete="username" />
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <Lock width={16} height={16} className="text-gray-400 shrink-0" />
                                                <Input type="password" placeholder={t('common.enter.password_placeholder')} value={password}
                                                    onChange={(e) => setPassword(e.target.value)}
                                                    autoComplete="current-password"
                                                    onKeyDown={(e) => { if (e.key === 'Enter') doLogin(); }} />
                                            </div>
                                        </>
                                    )
                                }

                                {
                                    !isLogin && (
                                        <>
                                            <div className="flex items-center gap-2">
                                                <User width={16} height={16} className="text-gray-400 shrink-0" />
                                                <Input placeholder={t('common.enter.name_placeholder')} value={name}
                                                    onChange={(e) => setName(e.target.value)} />
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <Mail width={16} height={16} className="text-gray-400 shrink-0" />
                                                <Input placeholder={t('common.enter.email_placeholder')} value={email}
                                                    onChange={(e) => setEmail(e.target.value)}
                                                    autoComplete="username" />
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <Lock width={16} height={16} className="text-gray-400 shrink-0" />
                                                <Input type="password" placeholder={t('common.enter.password_placeholder')} value={password}
                                                    onChange={(e) => setPassword(e.target.value)}
                                                    autoComplete="new-password"
                                                    onKeyDown={(e) => { if (e.key === 'Enter') doRegister(); }} />
                                            </div>
                                        </>
                                    )
                                }

                                {
                                    error && (
                                        <p className='p-1 text-red-500 text-sm'>
                                            {error}
                                        </p>
                                    )
                                }

                                <Button
                                    variant={"outline"}
                                    disabled={loading}
                                    className="w-full rounded-sm"
                                    onClick={isLogin ? doLogin : doRegister}
                                >
                                    <span className="ml-5">
                                        {
                                            isLogin
                                                ? <><LogIn width={16} height={16} className="inline mr-1" />{t('common.enter.sign_in')}</>
                                                : <><UserPlus width={16} height={16} className="inline mr-1" />{t('common.enter.sign_up')}</>
                                        }
                                    </span>
                                </Button>

                                {
                                    registerEnabled && (
                                        <div className="flex justify-center">
                                            <span
                                                className="text-xs text-primary cursor-pointer hover:underline"
                                                onClick={() => switchMode(isLogin ? 'register' : 'login')}
                                            >
                                                {isLogin ? t('common.enter.switch_to_register') : t('common.enter.switch_to_login')}
                                            </span>
                                        </div>
                                    )
                                }

                                {
                                    !registerEnabled && isLogin && (
                                        <p className="text-xs text-gray-400 text-center">
                                            {t('common.enter.register_disabled')}
                                        </p>
                                    )
                                }
                            </div>
                        )
                    }
                </div>
            </Modal>
        </>
    );
}

