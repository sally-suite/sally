import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Check, ImagePlus, Trash2 } from 'lucide-react';
import {
  Card,
  CardContent,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import PageHeader from '@/components/PageHeader';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from '@/components/ui/form';
import { getConfig, saveConfig } from '@/api/admin';
import { applyPrimaryColor, PRESET_PRIMARY_COLORS } from '@/lib/theme';

// Languages supported by the product (see packages/chat-list/locales).
const LANGUAGES: { code: string; label: string }[] = [
  { code: 'zh-CN', label: '简体中文' },
  { code: 'zh-TW', label: '繁體中文' },
  { code: 'en-US', label: 'English' },
  { code: 'ar', label: 'العربية' },
  { code: 'de', label: 'Deutsch' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
  { code: 'ru', label: 'Русский' },
  { code: 'vi', label: 'Tiếng Việt' },
];

const configSchema = z.object({
  site_name: z.string(),
  domain_name: z.string(),
  enable_regist: z.boolean().default(true),
  site_logo: z.string().default(''),
  enable_dark: z.boolean().default(true),
  supported_languages: z.array(z.string()).default([]),
  allow_model_select: z.boolean().default(true),
  allow_model_config: z.boolean().default(true),
  contact_email: z.string().default(''),
  contact_url: z.string().default(''),
  // Per-run agent step cap; '' → server applies its built-in default.
  agent_max_steps: z.string().regex(/^\d*$/, 'Invalid number').default(''),
  // Brand primary color (#RRGGBB); '' → keep the built-in default theme.
  primary_color: z
    .string()
    .regex(/^$|^#[0-9a-fA-F]{6}$/, 'Invalid color')
    .default(''),
});

type ConfigValues = z.infer<typeof configSchema>;

/** In-page section divider spanning both grid columns. */
function SectionHeading({ label, first = false }: { label: string; first?: boolean }) {
  return (
    <div className={cn('lg:col-span-2', first ? '' : 'mt-2 border-t pt-4')}>
      <h3 className="text-sm font-semibold text-foreground">{label}</h3>
    </div>
  );
}

export default function Config() {
  const { t } = useTranslation('config');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);
  const form = useForm<ConfigValues>({
    resolver: zodResolver(configSchema),
    defaultValues: {
      site_name: '',
      domain_name: '',
      enable_regist: true,
      site_logo: '',
      enable_dark: true,
      supported_languages: [],
      allow_model_select: true,
      allow_model_config: true,
      contact_email: '',
      contact_url: '',
      agent_max_steps: '',
      primary_color: '',
    },
  });

  useEffect(() => {
    (async () => {
      try {
        const [site, domain, regist, logo, dark, langs, modelSelect, modelConfig, contactEmail, contactUrl, primaryColor, agentMaxSteps] = await Promise.all([
          getConfig('site_name'),
          getConfig('domain_name'),
          getConfig('enable_regist'),
          getConfig('site_logo'),
          getConfig('enable_dark'),
          getConfig('supported_languages'),
          getConfig('allow_model_select'),
          getConfig('allow_model_config'),
          getConfig('contact_email'),
          getConfig('contact_url'),
          getConfig('primary_color'),
          getConfig('agent_max_steps'),
        ]);
        form.reset({
          site_name: site?.value || '',
          domain_name: domain?.value || '',
          enable_regist: regist?.value === 'true',
          site_logo: (logo?.value || '').trim(),
          enable_dark: dark?.value == null ? true : dark.value !== 'false',
          supported_languages: langs?.value
            ? langs.value.split(',').map((s) => s.trim()).filter(Boolean)
            : [],
          allow_model_select: modelSelect?.value == null ? true : modelSelect.value !== 'false',
          allow_model_config: modelConfig?.value == null ? true : modelConfig.value !== 'false',
          contact_email: (contactEmail?.value || '').trim() === '' ? '' : (contactEmail?.value || '').trim(),
          contact_url: (contactUrl?.value || '').trim() === '' ? '' : (contactUrl?.value || '').trim(),
          primary_color: /^#[0-9a-fA-F]{6}$/.test((primaryColor?.value || '').trim())
            ? (primaryColor?.value || '').trim()
            : '',
          agent_max_steps: (agentMaxSteps?.value || '').trim(),
        });
      } catch (e: any) {
        toast.error(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [form]);

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      form.setValue('site_logo', (reader.result as string) || '');
    };
    reader.readAsDataURL(file);
    // Reset input value so the same file can be picked again later.
    e.target.value = '';
  };

  const onSubmit = async (values: ConfigValues) => {
    setSaving(true);
    try {
      await saveConfig('site_name', values.site_name || ' ');
      await saveConfig('domain_name', values.domain_name || ' ');
      await saveConfig('enable_regist', values.enable_regist ? 'true' : 'false');
      await saveConfig('site_logo', values.site_logo || ' ');
      await saveConfig('enable_dark', values.enable_dark ? 'true' : 'false');
      await saveConfig(
        'supported_languages',
        values.supported_languages.length ? values.supported_languages.join(',') : ' '
      );
      await saveConfig('allow_model_select', values.allow_model_select ? 'true' : 'false');
      await saveConfig('allow_model_config', values.allow_model_config ? 'true' : 'false');
      await saveConfig('contact_email', values.contact_email.trim() || ' ');
      await saveConfig('contact_url', values.contact_url.trim() || ' ');
      await saveConfig('agent_max_steps', values.agent_max_steps.trim() || ' ');
      await saveConfig('primary_color', values.primary_color.trim() || ' ');
      toast.success(t('saved'));
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-5xl p-6">
      <PageHeader title={t('title')} description={t('desc')} />
      <Card>
        <CardContent className="pt-6">
          {loading ? (
            <p className="text-sm text-muted-foreground">{t('loading')}</p>
          ) : (
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <SectionHeading label={t('sectionSite')} first />
                <FormField
                  control={form.control}
                  name="site_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('siteName')}</FormLabel>
                      <FormControl>
                        <Input placeholder={t('siteNamePh')} {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="domain_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('domain')}</FormLabel>
                      <FormControl>
                        <Input placeholder={t('domainPh')} {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="site_logo"
                  render={({ field }) => (
                    <FormItem className="lg:col-span-2">
                      <FormLabel>{t('siteLogo')}</FormLabel>
                      <FormControl>
                        <div className="flex items-center gap-3">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                            {field.value ? (
                              <img
                                src={field.value}
                                alt={t('siteLogo')}
                                className="h-full w-full object-contain"
                              />
                            ) : (
                              <ImagePlus className="h-5 w-5 text-muted-foreground" />
                            )}
                          </div>
                          <input
                            ref={fileRef}
                            type="file"
                            accept="image/*,.svg"
                            className="hidden"
                            onChange={handleLogoChange}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => fileRef.current?.click()}
                          >
                            {t('uploadImage')}
                          </Button>
                          {field.value && (
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => field.onChange('')}
                            >
                              <Trash2 className="mr-1 h-4 w-4" />
                              {t('common:delete')}
                            </Button>
                          )}
                        </div>
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="primary_color"
                  render={({ field }) => (
                    <FormItem className="lg:col-span-2">
                      <FormLabel>{t('themeColor')}</FormLabel>
                      <p className="text-sm text-muted-foreground">{t('themeColorDesc')}</p>
                      <FormControl>
                        <div className="flex flex-wrap items-center gap-2">
                          {/* Preset brand colors; empty value = built-in default */}
                          {PRESET_PRIMARY_COLORS.map((color) => (
                            <button
                              key={color}
                              type="button"
                              title={color}
                              onClick={() => {
                                field.onChange(color);
                                applyPrimaryColor(color);
                              }}
                              className={cn(
                                'h-8 w-8 rounded-full border-2 transition-transform hover:scale-110',
                                field.value.toLowerCase() === color
                                  ? 'border-foreground'
                                  : 'border-transparent'
                              )}
                              style={{ backgroundColor: color }}
                            />
                          ))}
                          {/* Built-in default (clears the override) */}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              field.onChange('');
                              applyPrimaryColor('');
                            }}
                          >
                            {t('themeColorDefault')}
                          </Button>
                          {/* Custom color picker + hex input */}
                          <input
                            type="color"
                            aria-label={t('themeColor')}
                            value={field.value || '#22c55e'}
                            onChange={(e) => {
                              field.onChange(e.target.value);
                              applyPrimaryColor(e.target.value);
                            }}
                            className="h-8 w-10 cursor-pointer rounded border bg-transparent p-0"
                          />
                          <Input
                            className="w-32"
                            placeholder="#22C55E"
                            value={field.value}
                            onChange={(e) => {
                              field.onChange(e.target.value);
                              if (/^#[0-9a-fA-F]{6}$/.test(e.target.value.trim())) {
                                applyPrimaryColor(e.target.value.trim());
                              } else if (e.target.value.trim() === '') {
                                applyPrimaryColor('');
                              }
                            }}
                          />
                        </div>
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="contact_email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('contactEmail')}</FormLabel>
                      <p className="text-sm text-muted-foreground">{t('contactEmailDesc')}</p>
                      <FormControl>
                        <Input type="email" placeholder="support@example.com" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="contact_url"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('contactUrl')}</FormLabel>
                      <p className="text-sm text-muted-foreground">{t('contactUrlDesc')}</p>
                      <FormControl>
                        <Input placeholder="https://example.com/contact" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <SectionHeading label={t('sectionUsers')} />
                <FormField
                  control={form.control}
                  name="supported_languages"
                  render={({ field }) => (
                    <FormItem className="lg:col-span-2">
                      <FormLabel>{t('supportedLanguages')}</FormLabel>
                      <p className="text-sm text-muted-foreground">{t('supportedLanguagesDesc')}</p>
                      <FormControl>
                        <div className="flex flex-wrap gap-2">
                          {LANGUAGES.map((lang) => {
                            const active = field.value.includes(lang.code);
                            return (
                              <button
                                key={lang.code}
                                type="button"
                                onClick={() => {
                                  const next = active
                                    ? field.value.filter((c) => c !== lang.code)
                                    : [...field.value, lang.code];
                                  field.onChange(next);
                                }}
                                className={cn(
                                  'inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm transition-colors',
                                  active
                                    ? 'border-primary bg-primary/10 text-primary'
                                    : 'border-input text-muted-foreground hover:bg-muted'
                                )}
                              >
                                {active && <Check className="h-3.5 w-3.5" />}
                                {lang.label}
                              </button>
                            );
                          })}
                        </div>
                      </FormControl>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="enable_dark"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-lg border p-3">
                      <div>
                        <Label>{t('darkMode')}</Label>
                        <p className="text-sm text-muted-foreground">{t('darkModeDesc')}</p>
                      </div>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="enable_regist"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-lg border p-3">
                      <div>
                        <Label>{t('enableRegist')}</Label>
                        <p className="text-sm text-muted-foreground">{t('enableRegistDesc')}</p>
                      </div>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="allow_model_select"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-lg border p-3">
                      <div>
                        <Label>{t('allowModelSelect')}</Label>
                        <p className="text-sm text-muted-foreground">{t('allowModelSelectDesc')}</p>
                      </div>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="allow_model_config"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-lg border p-3">
                      <div>
                        <Label>{t('allowModelConfig')}</Label>
                        <p className="text-sm text-muted-foreground">{t('allowModelConfigDesc')}</p>
                      </div>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <SectionHeading label={t('sectionAgent')} />
                <FormField
                  control={form.control}
                  name="agent_max_steps"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('agentMaxSteps')}</FormLabel>
                      <p className="text-sm text-muted-foreground">{t('agentMaxStepsDesc')}</p>
                      <FormControl>
                        <Input
                          type="number"
                          min={1}
                          placeholder={t('agentMaxStepsPh')}
                          value={field.value}
                          onChange={(e) => field.onChange(e.target.value)}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <div className="lg:col-span-2">
                  <Button type="submit" disabled={saving}>
                    {saving ? t('saving') : t('save')}
                  </Button>
                </div>
              </form>
            </Form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
