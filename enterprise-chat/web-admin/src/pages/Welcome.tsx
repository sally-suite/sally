import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  Bot,
  Building2,
  CheckCircle2,
  Cloud,
  Database,
  BookOpen,
  Gauge,
  Laptop,
  MessageSquare,
  Server,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SUPPORTED_LANGS } from '@/locales/i18n';
import { request } from '@/api/client';
import { applyPrimaryColor } from '@/lib/theme';
import aiWorkspaceIllustration from '@/assets/ai-workspace.png';

const DEFAULT_LOGO = '/logo.png';
const BRAND_VIOLET = '#6c58e8';

type FeatureItem = { title: string; description: string };
type MobileStep = { title: string; description: string };

export default function Welcome() {
  const { t, i18n } = useTranslation('welcome');
  const [branding, setBranding] = useState({ logo: DEFAULT_LOGO, siteName: '' });

  useEffect(() => {
    let active = true;
    request<{ site_logo?: string; primary_color?: string; site_name?: string }>('/api/site/config')
      .then((data) => {
        if (!active) return;
        const color = (data?.primary_color || '').trim();
        if (/^#[0-9a-fA-F]{6}$/.test(color)) applyPrimaryColor(color);
        setBranding({
          logo: (data?.site_logo || '').trim() || DEFAULT_LOGO,
          siteName: (data?.site_name || '').trim(),
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const features = t('features.items', { returnObjects: true }) as FeatureItem[];
  const mobileSteps = t('mobile.steps', { returnObjects: true }) as MobileStep[];
  const heroTrust = t('hero.trust', { returnObjects: true }) as string[];
  const adminPoints = t('admin.items', { returnObjects: true }) as string[];
  const displayName = branding.siteName || t('header.productName');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top bar */}
      <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={branding.logo}
              alt=""
              className="h-9 w-9 shrink-0 rounded-lg object-contain"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{displayName}</p>
              <p className="hidden truncate text-xs text-slate-500 sm:block">{t('header.tagline')}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Select value={i18n.language} onValueChange={(lng) => i18n.changeLanguage(lng)}>
              <SelectTrigger className="h-9 w-[7.5rem] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SUPPORTED_LANGS.map((lng) => (
                  <SelectItem key={lng} value={lng}>
                    {lng === 'zh-CN' ? '简体中文' : 'English'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <a href="/docs/" className="hidden md:inline-flex">
              <Button variant="ghost" size="sm" className="gap-1.5">
                <BookOpen className="h-4 w-4" />
                {t('header.docsEntry')}
              </Button>
            </a>
            <a href="/chat" className="inline-flex">
              <Button variant="outline" size="sm" className="gap-1.5 px-2 sm:px-3">
                <MessageSquare className="h-4 w-4" />
                <span className="hidden sm:inline">{t('header.userEntry')}</span>
              </Button>
            </a>
            <a href="/admin">
              <Button
                size="sm"
                className="gap-1.5 text-white"
                style={{ backgroundColor: BRAND_VIOLET }}
              >
                <Gauge className="h-4 w-4" />
                {t('header.adminEntry')}
              </Button>
            </a>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-90"
          style={{
            background:
              'radial-gradient(ellipse 80% 60% at 50% -10%, color-mix(in srgb, #6c58e8 18%, white), transparent 70%)',
          }}
        />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:items-center lg:py-20">
          <div>
            <div
              className="mb-5 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium"
              style={{
                backgroundColor: 'color-mix(in srgb, #6c58e8 12%, white)',
                color: BRAND_VIOLET,
              }}
            >
              <Building2 className="h-4 w-4" />
              {t('hero.badge')}
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-[2.65rem] lg:leading-tight">
              {t('hero.title')}
            </h1>
            <p className="mt-2 text-lg font-medium text-slate-700">{t('hero.subtitle')}</p>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
              {t('hero.description')}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Button size="lg" className="h-12 w-full gap-2 rounded-full px-8 sm:w-auto" asChild>
                <a href="/chat">
                  {t('hero.ctaUser')}
                  <ArrowRight className="h-4 w-4" />
                </a>
              </Button>
              <Button size="lg" variant="outline" className="h-12 w-full rounded-full px-8 sm:w-auto" asChild>
                <a href="/admin">{t('hero.ctaAdmin')}</a>
              </Button>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
              {Array.isArray(heroTrust) &&
                heroTrust.map((label) => (
                  <li key={label} className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: BRAND_VIOLET }} />
                    {label}
                  </li>
                ))}
            </ul>
          </div>
          <div className="relative mx-auto w-full max-w-md lg:max-w-none">
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 shadow-2xl">
              <img
                src={aiWorkspaceIllustration}
                alt=""
                className="h-auto w-full object-cover opacity-95"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 to-transparent p-5">
                <p className="text-sm font-semibold text-white">{t('hero.visualCaption')}</p>
                <p className="mt-1 text-xs text-slate-300">{t('hero.visualNote')}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="text-center">
            <div
              className="mb-4 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium"
              style={{
                backgroundColor: 'color-mix(in srgb, #6c58e8 10%, white)',
                color: BRAND_VIOLET,
              }}
            >
              <Sparkles className="h-4 w-4" />
              {t('features.badge')}
            </div>
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">{t('features.title')}</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-600">{t('features.subtitle')}</p>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.isArray(features) &&
              features.map((item, index) => (
                <FeatureCard key={item.title} index={index} title={item.title} description={item.description} />
              ))}
          </div>
        </div>
      </section>

      {/* Mobile + relay */}
      <section id="mobile" className="border-y border-slate-200 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <div
                className="mb-4 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium"
                style={{
                  backgroundColor: 'color-mix(in srgb, #6c58e8 10%, white)',
                  color: BRAND_VIOLET,
                }}
              >
                <Smartphone className="h-4 w-4" />
                {t('mobile.badge')}
              </div>
              <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">{t('mobile.title')}</h2>
              <p className="mt-4 text-slate-600 leading-relaxed">{t('mobile.description')}</p>
              <div className="mt-8 space-y-5">
                {Array.isArray(mobileSteps) &&
                  mobileSteps.map((step, index) => (
                    <div key={step.title} className="flex gap-4">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
                        style={{ backgroundColor: BRAND_VIOLET }}
                      >
                        {index + 1}
                      </div>
                      <div>
                        <h3 className="font-semibold text-slate-900">{step.title}</h3>
                        <p className="mt-1 text-sm leading-relaxed text-slate-600">{step.description}</p>
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 shadow-sm">
              <TopologyDiagram labels={t('mobile.diagram', { returnObjects: true }) as Record<string, string>} />
            </div>
          </div>
        </div>
      </section>

      {/* Security */}
      <section id="security" className="py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <div>
              <div
                className="mb-4 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium"
                style={{
                  backgroundColor: 'color-mix(in srgb, #6c58e8 10%, white)',
                  color: BRAND_VIOLET,
                }}
              >
                <Shield className="h-4 w-4" />
                {t('security.badge')}
              </div>
              <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">{t('security.title')}</h2>
              <p className="mt-4 text-slate-600 leading-relaxed">{t('security.description')}</p>
              <ul className="mt-6 space-y-3">
                {(t('security.points', { returnObjects: true }) as string[]).map((point) => (
                  <li key={point} className="flex items-start gap-2 text-slate-700">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" style={{ color: BRAND_VIOLET }} />
                    <span className="text-sm leading-relaxed">{point}</span>
                  </li>
                ))}
              </ul>
            </div>
            <SecurityPanel labels={t('security.panel', { returnObjects: true }) as Record<string, string>} />
          </div>
        </div>
      </section>

      {/* Admin brief */}
      <section id="admin" className="border-t border-slate-200 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">{t('admin.title')}</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-600">{t('admin.subtitle')}</p>
          </div>
          <div className="mx-auto mt-10 grid max-w-3xl gap-3 sm:grid-cols-2">
            {Array.isArray(adminPoints) &&
              adminPoints.map((point) => (
                <div
                  key={point}
                  className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
                >
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" style={{ color: BRAND_VIOLET }} />
                  <span className="text-sm text-slate-700">{point}</span>
                </div>
              ))}
          </div>
          <div className="mx-auto mt-10 flex max-w-md justify-center">
            <Button className="gap-2 rounded-full px-8" style={{ backgroundColor: BRAND_VIOLET }} asChild>
              <a href="/admin">
                {t('admin.cta')}
                <ArrowRight className="h-4 w-4" />
              </a>
            </Button>
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section
        className="py-16 text-center text-white sm:py-20"
        style={{
          background: `linear-gradient(135deg, ${BRAND_VIOLET} 0%, #4135c8 50%, #2d2657 100%)`,
        }}
      >
        <div className="mx-auto max-w-2xl px-4 sm:px-6">
          <h2 className="text-2xl font-bold sm:text-3xl">{t('cta.title')}</h2>
          <p className="mt-3 text-white/85">{t('cta.subtitle')}</p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button
              size="lg"
              className="h-12 w-full gap-2 rounded-full bg-white px-8 text-slate-900 hover:bg-slate-100 sm:w-auto"
              asChild
            >
              <a href="/chat">
                {t('cta.user')}
                <ArrowRight className="h-4 w-4" />
              </a>
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="h-12 w-full rounded-full border-white/40 bg-transparent px-8 text-white hover:bg-white/10 sm:w-auto"
              asChild
            >
              <a href="/admin">{t('cta.admin')}</a>
            </Button>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white py-8 text-center text-xs text-slate-500">
        {t('footer.note')}
      </footer>
    </div>
  );
}

const FEATURE_ICONS = [Server, Database, Shield, Bot, Users, MessageSquare] as const;

function FeatureCard({
  index,
  title,
  description,
}: {
  index: number;
  title: string;
  description: string;
}) {
  const Icon = FEATURE_ICONS[index % FEATURE_ICONS.length] || Sparkles;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-md">
      <div
        className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl"
        style={{ backgroundColor: 'color-mix(in srgb, #6c58e8 12%, white)' }}
      >
        <Icon className="h-6 w-6" style={{ color: '#6c58e8' }} />
      </div>
      <h3 className="font-semibold text-slate-900">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
    </div>
  );
}

function TopologyDiagram({ labels }: { labels: Record<string, string> }) {
  return (
    <div className="space-y-3 font-mono text-xs">
      <NodeRow icon={Smartphone} label={labels.phone} accent="sky" />
      <ArrowDown />
      <NodeRow icon={Cloud} label={labels.enterprise} accent="violet" highlight />
      <ArrowDown />
      <NodeRow icon={Laptop} label={labels.desk} accent="emerald" />
      <p className="pt-3 text-center text-[11px] leading-relaxed text-slate-500">{labels.note}</p>
    </div>
  );
}

function ArrowDown() {
  return (
    <div className="flex justify-center text-violet-500">
      <ArrowRight className="h-4 w-4 rotate-90" />
    </div>
  );
}

function NodeRow({
  icon: Icon,
  label,
  accent,
  highlight,
}: {
  icon: typeof Smartphone;
  label: string;
  accent: 'sky' | 'violet' | 'emerald';
  highlight?: boolean;
}) {
  const colors = {
    sky: 'text-sky-600 bg-sky-50 border-sky-200',
    violet: 'text-violet-700 bg-violet-50 border-violet-300',
    emerald: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  };
  return (
    <div
      className={`flex items-center gap-3 rounded-lg border px-4 py-3 ${colors[accent]} ${highlight ? 'ring-2 ring-violet-200' : ''}`}
    >
      <Icon className="h-5 w-5 shrink-0" />
      <span className="text-left text-sm font-medium leading-snug text-slate-800">{label}</span>
    </div>
  );
}

function SecurityPanel({ labels }: { labels: Record<string, string> }) {
  return (
    <div className="rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-200 shadow-xl">
      <div className="mb-4 flex items-center gap-2 border-b border-slate-700 pb-3">
        <div className="h-2.5 w-2.5 rounded-full bg-red-500" />
        <div className="h-2.5 w-2.5 rounded-full bg-yellow-500" />
        <div className="h-2.5 w-2.5 rounded-full bg-green-500" />
        <span className="ml-2 text-xs text-slate-400">{labels.title}</span>
      </div>
      <div className="space-y-3 text-xs">
        <p className="text-slate-400">{labels.clients}</p>
        <p className="font-semibold text-white">{labels.server}</p>
        <p className="text-slate-400">{labels.data}</p>
        <p className="rounded-lg border border-violet-500/40 bg-violet-500/10 p-3 text-violet-200">{labels.note}</p>
      </div>
    </div>
  );
}