import React, { useEffect, useState } from 'react';
import { Loader2, Mail, Lock, User, LogIn, UserPlus } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import { getLocalStore, setToken } from 'chat-list/local/local';
import { loginByEmail, registerByEmail } from 'chat-list/service/auth';
import useUserState from 'chat-list/hook/useUserState';
import { useSiteConfig } from 'chat-list/store/siteConfig';
import { useTranslation } from 'react-i18next';
import { Button } from 'chat-list/components/ui/button';

type AuthMode = 'login' | 'register';
export type { AuthMode };

interface ILoginPanelProps {
    /** Called after a successful login / register (auth state refreshed). */
    onSuccess?: () => void;
    /** Notified when the user switches between login and register mode. */
    onModeChange?: (mode: AuthMode) => void;
    /**
     * `true` renders just the form (for embedding in a modal, e.g. the
     * in-app login dialog); `false` renders a full-screen centered card
     * (used by the unauthenticated login shell in main/index.enter.tsx).
     */
    compact?: boolean;
}

/**
 * Enterprise / self-hosted login + registration form.
 *
 * The enterprise server authenticates with an email + password via
 * POST /auth/login, and optionally supports self-registration via
 * POST /auth/register (controlled by site config `allowRegister`).
 *
 * On success the auth state is refreshed through `checkUserState()`, which
 * flips `user.isAuthenticated` — the app gate (AppGate) then shows the main
 * page automatically; callers only need `onSuccess` to close a dialog.
 *
 * NOTE: this file must be picked up by the enterprise build's webpack
 * `resolve.extensions` (e.g. ['.enter.tsx', '.enter.ts', ...]) so that
 * `import LoginPanel from 'chat-list/components/login-panel'` resolves to
 * index.enter.tsx for the enterprise bundle.
 */
export default function LoginPanel({ onSuccess, onModeChange, compact = false }: ILoginPanelProps) {
    const { checkUserState } = useUserState();
    const { siteConfig } = useSiteConfig();
    const [mode, setMode] = useState<AuthMode>('login');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [name, setName] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    // Registration is controlled by the site config (`allowRegister`); it is
    // allowed by default, so the form shows the register option unless an
    // admin has explicitly turned it off.
    const registerEnabled = siteConfig.allowRegister !== false;
    const { t } = useTranslation('base');

    // Prefill the last known account (stored at registration time).
    useEffect(() => {
        let cancelled = false;
        (async () => {
            const user = await getLocalStore('user-info');
            if (!user || cancelled) {
                return;
            }
            setEmail(user.id);
            setName(user.name);
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        onModeChange?.(mode);
    }, [mode]);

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
            onSuccess?.();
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
            onSuccess?.();
        } catch (e) {
            setError(e.message || t('common.enter.register_failed'));
        } finally {
            setLoading(false);
        }
    };

    const isLogin = mode === 'login';

    const form = (
        <div className="space-y-2">
            {
                loading && (
                    <div className='flex flex-row justify-center py-4'>
                        <Loader2 className="ml-1 rotate" width={16} height={16} />
                    </div>
                )
            }

            {
                !loading && (
                    <>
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
                            className="w-full rounded-sm text-center"
                            onClick={isLogin ? doLogin : doRegister}
                            size="sm"
                        >
                            <span className="">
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
                    </>
                )
            }
        </div>
    );

    if (compact) {
        return <div className="p-1 space-y-3">{form}</div>;
    }

    // Full-screen login page (unauthenticated shell).
    return (
        <div className='w-full h-screen flex flex-col items-center justify-center'>
            <div className='w-4/5 max-w-[320px] min-w-[250px] p-6 rounded-lg border shadow-sm bg-white dark:bg-secondary space-y-4'>
                <h2 className='text-lg font-semibold text-center'>
                    {isLogin ? t('common.enter.login') : t('common.enter.register')}
                </h2>
                {form}
            </div>
        </div>
    );
}