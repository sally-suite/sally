import React, { useEffect, useState, type CSSProperties } from 'react';
import { Eye, EyeOff, Loader2, Lock, LogIn, Mail, User, UserPlus } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import { getLocalStore, setToken } from 'chat-list/local/local';
import { loginByEmail, registerByEmail } from 'chat-list/service/auth';
import useUserState from 'chat-list/hook/useUserState';
import { useSiteConfig } from 'chat-list/store/siteConfig';
import { useTranslation } from 'react-i18next';
import { Button } from 'chat-list/components/ui/button';
import aiWorkspaceImage from 'chat-list/assets/img/ai-workspace.png';
import defaultLogo from 'chat-list/assets/icon/logo.png';
import { IS_MOBILE_BUILD } from 'chat-list/utils/mobile-build';

const DEFAULT_LOGO = '/logo.png';

const ILLUSTRATION_FADE =
    'linear-gradient(to bottom, transparent 0%, #000 16%, #000 92%, transparent 100%)';

type AuthMode = 'login' | 'register';
export type { AuthMode };

interface ILoginPanelProps {
    /** Called after a successful login / register (auth state refreshed). */
    onSuccess?: () => void;
    /** Notified when the user switches between login and register mode. */
    onModeChange?: (mode: AuthMode) => void;
    /** Embedded in the in-app modal instead of the full-screen auth shell. */
    compact?: boolean;
}

/**
 * Enterprise email login + registration, shared by the full-screen auth gate
 * and the in-app login modal. Logo, palette and registration availability all
 * come from the public site configuration.
 */
export default function LoginPanel({ onSuccess, onModeChange, compact = false }: ILoginPanelProps) {
    const { checkUserState } = useUserState();
    const { siteConfig } = useSiteConfig();
    const [mode, setMode] = useState<AuthMode>('login');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [name, setName] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const registerEnabled = siteConfig.allowRegister !== false;
    const { t } = useTranslation('base');

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const user = await getLocalStore('user-info');
            if (!user || cancelled) return;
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

    const switchMode = (nextMode: AuthMode) => {
        setMode(nextMode);
        setError('');
        setShowPassword(false);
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
    const configuredColor = /^#[0-9a-fA-F]{6}$/.test(siteConfig.primaryColor || '')
        ? siteConfig.primaryColor
        : '';
    const brandName = siteConfig.siteName.trim() || t('common.enter.enterprise_name', 'Enterprise');
    // 登录页永远处于未登录态，站点配置（GET /site/config）可能拿不到
    // （服务器不可达 / 管理员没配 / 退出登录后）。移动端不能依赖服务器资源：
    // 管理员配了 logo 就用配置的，否则用打包进应用的默认 logo，保证恒有图。
    // 企业端 Web 同源部署 '/logo.png' 恒可用，保持原兜底不变。
    const logo = IS_MOBILE_BUILD
        ? siteConfig.siteLogo.trim() || defaultLogo
        : siteConfig.siteLogo.trim() || DEFAULT_LOGO;
    const themeStyle = {
        '--login-accent': configuredColor || '#6c58e8',
        '--login-accent-start': configuredColor ? `color-mix(in srgb, ${configuredColor} 88%, white)` : '#4779ed',
        '--login-accent-light': configuredColor ? `color-mix(in srgb, ${configuredColor} 58%, white)` : '#879dff',
        '--login-accent-dark': configuredColor ? `color-mix(in srgb, ${configuredColor} 76%, black)` : '#4135c8',
        '--login-accent-soft': configuredColor ? `color-mix(in srgb, ${configuredColor} 12%, white)` : '#e5eaff',
        '--login-accent-faint': configuredColor ? `color-mix(in srgb, ${configuredColor} 4%, white)` : '#f7f8ff',
        '--login-accent-ring': configuredColor ? `color-mix(in srgb, ${configuredColor} 20%, white)` : '#ede9fe',
        '--login-accent-glow': configuredColor ? `color-mix(in srgb, ${configuredColor} 20%, transparent)` : 'rgba(139, 119, 239, 0.2)',
        '--login-accent-shadow': configuredColor ? `color-mix(in srgb, ${configuredColor} 18%, transparent)` : 'rgba(82, 91, 169, 0.18)',
        '--login-button-shadow': configuredColor ? `color-mix(in srgb, ${configuredColor} 24%, transparent)` : 'rgba(102, 80, 230, 0.22)',
        '--login-accent-foreground': configuredColor ? 'hsl(var(--primary-foreground))' : '#ffffff',
    } as CSSProperties;
    const inputClass = 'h-12 rounded-lg border-slate-200 bg-white pl-11 pr-4 text-sm text-slate-900 shadow-[0_2px_8px_rgba(45,55,110,0.04)] placeholder:text-slate-400 focus-visible:border-[var(--login-accent)] focus-visible:ring-2 focus-visible:ring-[var(--login-accent-ring)] disabled:opacity-60';

    const card = (
        <div
            className={`grid w-full overflow-hidden bg-white text-slate-900 md:min-h-[590px] md:grid-cols-[8fr_5fr] ${compact ? '' : 'max-w-[920px] rounded-[24px] border border-white/90'}`}
            style={compact ? themeStyle : undefined}
        >
            <section
                className="relative hidden overflow-hidden md:block"
                style={{
                    background:
                        'radial-gradient(circle at 48% 48%, rgba(255,255,255,.9), transparent 43%), linear-gradient(155deg, var(--login-accent-faint) 0%, var(--login-accent-soft) 54%, var(--login-accent-faint) 100%)',
                }}
            >
                <img
                    src={aiWorkspaceImage}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-center"
                    style={{
                        maskImage: ILLUSTRATION_FADE,
                        WebkitMaskImage: ILLUSTRATION_FADE,
                        transform: 'translateY(32px)',
                    }}
                />
                <div
                    className="pointer-events-none absolute inset-x-0 top-0 h-[52%]"
                    style={{ background: 'linear-gradient(to bottom, #ffffff 0%, rgba(255,255,255,.92) 34%, rgba(255,255,255,0) 100%)' }}
                />

                <div className="relative z-10 px-10 pt-14">
                    <div className="flex items-center gap-3">
                        {logo ? (
                            <img src={logo} alt={brandName} className="h-10 w-10 shrink-0 rounded-xl bg-white/70 p-1 object-contain shadow-sm" />
                        ) : null}
                        <h1 className="break-words text-[22px] font-semibold tracking-tight text-slate-950">{brandName}</h1>
                    </div>
                    <p className="mt-5 whitespace-nowrap text-[12px] tracking-wide text-slate-600">
                        {t('common.enter.enterprise_tagline', 'Intelligent · Collaborative · Secure')}
                    </p>
                    <div
                        className="mt-4 h-[3px] w-6 rounded-full"
                        style={{ background: 'linear-gradient(90deg, var(--login-accent-start), var(--login-accent))' }}
                    />
                </div>
            </section>

            <section className="relative flex min-w-0 items-center bg-white/95 px-6 py-10 sm:px-10 md:px-10 md:py-14">
                <div className="w-full">
                    <div className="mb-6 flex items-center gap-3 md:hidden">
                        {logo ? (
                            <img src={logo} alt={brandName} className="h-10 w-10 rounded-lg object-contain" />
                        ) : null}
                        <span className="truncate text-sm font-medium text-slate-700">{brandName}</span>
                    </div>
                    <header>
                        <h2 className="text-[26px] font-semibold tracking-tight text-slate-950">
                            {isLogin ? t('common.enter.login') : t('common.enter.register')}
                        </h2>
                        <p className="mt-2 text-sm text-slate-400">
                            {isLogin
                                ? t('common.enter.login_subtitle', 'Welcome back. Sign in to your account')
                                : t('common.enter.register_subtitle', 'Create an account to get started')}
                        </p>
                    </header>

                    <form
                        className="mt-7 space-y-4"
                        onSubmit={(event) => {
                            event.preventDefault();
                            if (!loading) {
                                void (isLogin ? doLogin() : doRegister());
                            }
                        }}
                    >
                        {!isLogin && (
                            <div className="relative">
                                <User className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                                <Input
                                    aria-label={t('common.enter.name_placeholder')}
                                    placeholder={t('common.enter.name_placeholder')}
                                    value={name}
                                    onChange={(event) => setName(event.target.value)}
                                    autoComplete="name"
                                    disabled={loading}
                                    className={inputClass}
                                />
                            </div>
                        )}
                        <div className="relative">
                            <Mail className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                            <Input
                                type="email"
                                aria-label={t('common.enter.email_placeholder')}
                                placeholder={t('common.enter.email_placeholder')}
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                                autoComplete="username"
                                disabled={loading}
                                className={inputClass}
                            />
                        </div>
                        <div className="relative">
                            <Lock className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                            <Input
                                type={showPassword ? 'text' : 'password'}
                                aria-label={t('common.enter.password_placeholder')}
                                placeholder={t('common.enter.password_placeholder')}
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                autoComplete={isLogin ? 'current-password' : 'new-password'}
                                disabled={loading}
                                className={`${inputClass} pr-12`}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((visible) => !visible)}
                                className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-50 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--login-accent-ring)]"
                                aria-label={showPassword
                                    ? t('common.enter.hide_password', 'Hide password')
                                    : t('common.enter.show_password', 'Show password')}
                            >
                                {showPassword ? <Eye className="h-[18px] w-[18px]" /> : <EyeOff className="h-[18px] w-[18px]" />}
                            </button>
                        </div>

                        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}

                        <Button
                            type="submit"
                            disabled={loading}
                            className="h-11 w-full rounded-md border-0 text-sm font-medium transition-all focus-visible:ring-2 focus-visible:ring-[var(--login-accent-ring)] focus-visible:ring-offset-2 disabled:opacity-70"
                            style={{
                                color: 'var(--login-accent-foreground)',
                                background: 'linear-gradient(90deg, var(--login-accent-start), var(--login-accent))',
                                boxShadow: '0 8px 20px var(--login-button-shadow)',
                            }}
                        >
                            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : isLogin ? <LogIn className="mr-2 h-4 w-4" /> : <UserPlus className="mr-2 h-4 w-4" />}
                            {isLogin ? t('common.enter.sign_in') : t('common.enter.sign_up')}
                        </Button>
                    </form>

                    {registerEnabled ? (
                        <div className="mt-6 text-center">
                            <button
                                type="button"
                                className="text-[13px] text-[var(--login-accent)] transition-colors hover:text-[var(--login-accent-dark)] hover:underline focus-visible:outline-none focus-visible:underline"
                                onClick={() => switchMode(isLogin ? 'register' : 'login')}
                            >
                                {isLogin ? t('common.enter.switch_to_register') : t('common.enter.switch_to_login')}
                            </button>
                        </div>
                    ) : isLogin ? (
                        <p className="mt-6 text-center text-xs text-slate-400">
                            {t('common.enter.register_disabled')}
                        </p>
                    ) : null}
                </div>
            </section>
        </div>
    );

    if (compact) return card;

    return (
        <div
            className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-8 sm:px-6"
            style={{
                ...themeStyle,
                background: 'radial-gradient(circle at 16% 12%, rgba(255,255,255,.95), transparent 34%), radial-gradient(circle at 86% 88%, var(--login-accent-glow), transparent 38%), linear-gradient(135deg, #f7f8ff 0%, var(--login-accent-faint) 48%, var(--login-accent-soft) 100%)',
            }}
        >
            <div className="pointer-events-none absolute -left-28 top-1/3 h-80 w-80 rounded-full bg-[var(--login-accent-glow)] blur-3xl" />
            <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-[var(--login-accent-glow)] blur-3xl" />
            <div className="relative z-10 w-full max-w-[920px] rounded-[24px]" style={{ boxShadow: '0 28px 80px var(--login-accent-shadow)' }}>
                {card}
            </div>
        </div>
    );
}
