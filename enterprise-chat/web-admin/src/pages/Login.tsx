import { useEffect, useState, type CSSProperties } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  LogIn,
  Mail,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { login, setSession, decodeTokenPayload, clearSession, request } from '@/api/client';
import { applyPrimaryColor } from '@/lib/theme';
import aiWorkspaceIllustration from '@/assets/ai-workspace.png';

const REMEMBER_EMAIL_KEY = 'admin_remembered_email';
const DEFAULT_LOGO = '/logo.png';

type LoginValues = {
  email: string;
  password: string;
};

const ILLUSTRATION_FADE =
  'linear-gradient(to bottom, transparent 0%, #000 16%, #000 92%, transparent 100%)';

export default function Login() {
  const { t } = useTranslation('login');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(() => localStorage.getItem(REMEMBER_EMAIL_KEY) !== null);
  const [branding, setBranding] = useState({ logo: DEFAULT_LOGO, primaryColor: '' });
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    request<{ site_logo?: string; primary_color?: string }>('/api/site/config')
      .then((data) => {
        if (!active) return;
        const color = (data?.primary_color || '').trim();
        const primaryColor = /^#[0-9a-fA-F]{6}$/.test(color) ? color : '';
        if (primaryColor) applyPrimaryColor(primaryColor);
        setBranding({
          logo: (data?.site_logo || '').trim() || DEFAULT_LOGO,
          primaryColor,
        });
      })
      .catch(() => {
        // Keep the bundled logo and default palette when public config is unavailable.
      });
    return () => {
      active = false;
    };
  }, []);

  const color = branding.primaryColor;
  const themeStyle = {
    '--login-accent': color || '#6c58e8',
    '--login-accent-start': color ? `color-mix(in srgb, ${color} 88%, white)` : '#4779ed',
    '--login-accent-light': color ? `color-mix(in srgb, ${color} 58%, white)` : '#879dff',
    '--login-accent-dark': color ? `color-mix(in srgb, ${color} 76%, black)` : '#4135c8',
    '--login-accent-soft': color ? `color-mix(in srgb, ${color} 12%, white)` : '#e5eaff',
    '--login-accent-faint': color ? `color-mix(in srgb, ${color} 4%, white)` : '#f7f8ff',
    '--login-accent-ring': color ? `color-mix(in srgb, ${color} 20%, white)` : '#ede9fe',
    '--login-accent-glow': color ? `color-mix(in srgb, ${color} 20%, transparent)` : 'rgba(139, 119, 239, 0.2)',
    '--login-accent-shadow': color ? `color-mix(in srgb, ${color} 18%, transparent)` : 'rgba(82, 91, 169, 0.18)',
    '--login-button-shadow': color ? `color-mix(in srgb, ${color} 24%, transparent)` : 'rgba(102, 80, 230, 0.22)',
    '--login-accent-foreground': color ? 'hsl(var(--primary-foreground))' : '#ffffff',
    background:
      'radial-gradient(circle at 16% 12%, rgba(255,255,255,.95), transparent 34%), radial-gradient(circle at 86% 88%, var(--login-accent-glow), transparent 38%), linear-gradient(135deg, #f7f8ff 0%, var(--login-accent-faint) 48%, var(--login-accent-soft) 100%)',
  } as CSSProperties;

  // Built inside the component so validation messages react to language changes.
  const loginSchema = z.object({
    email: z.string().min(1, t('emailRequired')).email(t('emailInvalid')),
    password: z.string().min(1, t('passwordRequired')),
  });

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: localStorage.getItem(REMEMBER_EMAIL_KEY) || '',
      password: '',
    },
  });

  const onSubmit = async (values: LoginValues) => {
    setLoading(true);
    try {
      const token = await login(values.email, values.password);
      const payload = decodeTokenPayload(token);
      if (!payload?.isAdmin) {
        toast.error(t('notAdmin'));
        return;
      }
      if (remember) {
        localStorage.setItem(REMEMBER_EMAIL_KEY, values.email);
      } else {
        localStorage.removeItem(REMEMBER_EMAIL_KEY);
      }
      setSession(token, { email: values.email, isAdmin: !!payload.isAdmin });
      toast.success(t('success'));
      navigate('/', { replace: true });
    } catch (e: any) {
      clearSession();
      toast.error(e.message || t('failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-8 sm:px-6"
      style={themeStyle}
    >
      <div className="pointer-events-none absolute -left-28 top-1/3 h-80 w-80 rounded-full bg-[var(--login-accent-glow)] blur-3xl" />
      <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-[var(--login-accent-glow)] blur-3xl" />

      <main
        className="relative z-10 grid w-full max-w-[920px] overflow-hidden rounded-[24px] border border-white/90 bg-white md:min-h-[590px] md:grid-cols-[8fr_5fr]"
        style={{ boxShadow: '0 28px 80px var(--login-accent-shadow)' }}
      >
        <section
          className="relative hidden overflow-hidden md:block"
          style={{
            background:
              'radial-gradient(circle at 48% 48%, rgba(255,255,255,.9), transparent 43%), linear-gradient(155deg, var(--login-accent-faint) 0%, var(--login-accent-soft) 54%, var(--login-accent-faint) 100%)',
          }}
        >
          <img
            src={aiWorkspaceIllustration}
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
            <img src={branding.logo} alt={t('siteName')} className="h-11 w-11 rounded-lg object-contain" />
            <h1 className="mt-5 text-[25px] font-semibold tracking-tight text-slate-950">{t('brandTitle')}</h1>
            <p className="mt-3 whitespace-nowrap text-[13px] tracking-wide text-slate-600">{t('brandDescription')}</p>
            <div
              className="mt-4 h-[3px] w-6 rounded-full"
              style={{ background: 'linear-gradient(90deg, var(--login-accent-start), var(--login-accent))' }}
            />
          </div>
        </section>

        <section className="relative flex min-w-0 items-center bg-white/95 px-6 py-12 sm:px-10 md:px-10 md:py-14">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="absolute right-5 top-5 rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--login-accent)]"
            aria-label={t('close')}
          >
            <X className="h-4 w-4" />
          </button>

          <div className="w-full">
            <header>
              <h2 className="text-[26px] font-semibold tracking-tight text-slate-950">{t('title')}</h2>
              <p className="mt-2 text-sm text-slate-400">{t('subtitle')}</p>
            </header>

            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="mt-8 space-y-5">
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem className="space-y-0">
                      <FormLabel className="sr-only">{t('email')}</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Mail className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                          <Input
                            placeholder={t('emailPlaceholder')}
                            autoComplete="username"
                            className="h-12 rounded-lg border-slate-200 bg-white pl-11 pr-4 text-sm shadow-[0_2px_8px_rgba(45,55,110,0.04)] placeholder:text-slate-400 focus-visible:border-[var(--login-accent)] focus-visible:ring-2 focus-visible:ring-[var(--login-accent-ring)]"
                            {...field}
                          />
                        </div>
                      </FormControl>
                      <FormMessage className="pt-1.5 text-xs" />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem className="space-y-0">
                      <FormLabel className="sr-only">{t('password')}</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                          <Input
                            type={showPassword ? 'text' : 'password'}
                            placeholder={t('passwordPlaceholder')}
                            autoComplete="current-password"
                            className="h-12 rounded-lg border-slate-200 bg-white pl-11 pr-12 text-sm shadow-[0_2px_8px_rgba(45,55,110,0.04)] placeholder:text-slate-400 focus-visible:border-[var(--login-accent)] focus-visible:ring-2 focus-visible:ring-[var(--login-accent-ring)]"
                            {...field}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((visible) => !visible)}
                            className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-50 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--login-accent-ring)]"
                            aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                          >
                            {showPassword ? <Eye className="h-[18px] w-[18px]" /> : <EyeOff className="h-[18px] w-[18px]" />}
                          </button>
                        </div>
                      </FormControl>
                      <FormMessage className="pt-1.5 text-xs" />
                    </FormItem>
                  )}
                />

                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-0.5 text-[13px]">
                  <label className="group inline-flex cursor-pointer select-none items-center gap-2 text-slate-600">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(event) => setRemember(event.target.checked)}
                      className="peer sr-only"
                    />
                    <span className="flex h-[17px] w-[17px] items-center justify-center rounded border border-slate-300 bg-white text-transparent transition-colors peer-checked:border-[var(--login-accent)] peer-checked:bg-[var(--login-accent)] peer-checked:text-[var(--login-accent-foreground)] peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--login-accent-ring)] peer-focus-visible:ring-offset-2">
                      <Check className="h-3 w-3" strokeWidth={3} />
                    </span>
                    {t('rememberMe')}
                  </label>
                  <button
                    type="button"
                    onClick={() => toast.info(t('contactAdmin'))}
                    className="text-[var(--login-accent)] transition-colors hover:text-[var(--login-accent-dark)] focus-visible:outline-none focus-visible:underline"
                  >
                    {t('forgotPassword')}
                  </button>
                </div>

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
                  {loading ? <Loader2 className="animate-spin" /> : <LogIn />}
                  {loading ? t('submitting') : t('submit')}
                </Button>
              </form>
            </Form>

          </div>
        </section>
      </main>
    </div>
  );
}
