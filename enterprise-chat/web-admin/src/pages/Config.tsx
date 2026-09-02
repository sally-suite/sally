import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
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
});

type ConfigValues = z.infer<typeof configSchema>;

export default function Config() {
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
    },
  });

  useEffect(() => {
    (async () => {
      try {
        const [site, domain, regist, logo, dark, langs, modelSelect, modelConfig, contactEmail, contactUrl] = await Promise.all([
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
      toast.success('配置已保存');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-5xl p-6">
      <PageHeader title="站点配置" description="管理站点名称、Logo、主题、语言与注册策略" />
      <Card>
        <CardContent className="pt-6">
          {loading ? (
            <p className="text-sm text-muted-foreground">加载中...</p>
          ) : (
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <FormField
                  control={form.control}
                  name="site_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>站点名称</FormLabel>
                      <FormControl>
                        <Input placeholder="Sally Enterprise" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="domain_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>站点域名</FormLabel>
                      <FormControl>
                        <Input placeholder="http://chat.example.com" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="site_logo"
                  render={({ field }) => (
                    <FormItem className="lg:col-span-2">
                      <FormLabel>站点 Logo</FormLabel>
                      <FormControl>
                        <div className="flex items-center gap-3">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                            {field.value ? (
                              <img
                                src={field.value}
                                alt="站点 Logo"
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
                            上传图片 / SVG
                          </Button>
                          {field.value && (
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => field.onChange('')}
                            >
                              <Trash2 className="mr-1 h-4 w-4" />
                              删除
                            </Button>
                          )}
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
                      <FormLabel>联系邮箱</FormLabel>
                      <p className="text-sm text-muted-foreground">用于"联系我们"，留空则不显示</p>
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
                      <FormLabel>联系网址</FormLabel>
                      <p className="text-sm text-muted-foreground">例如官网、工单系统或企业微信链接，留空则不显示</p>
                      <FormControl>
                        <Input placeholder="https://example.com/contact" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="supported_languages"
                  render={({ field }) => (
                    <FormItem className="lg:col-span-2">
                      <FormLabel>支持的语言</FormLabel>
                      <p className="text-sm text-muted-foreground">选择站点可切换显示的语言</p>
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
                        <Label>深色模式</Label>
                        <p className="text-sm text-muted-foreground">为站点启用深色主题</p>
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
                        <Label>开放用户注册</Label>
                        <p className="text-sm text-muted-foreground">允许用户自助注册</p>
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
                        <Label>允许选择模型</Label>
                        <p className="text-sm text-muted-foreground">允许用户切换/选择模型</p>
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
                        <Label>允许配置模型参数</Label>
                        <p className="text-sm text-muted-foreground">允许用户调整温度、最大 Tokens、思考等参数</p>
                      </div>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <div className="lg:col-span-2">
                  <Button type="submit" disabled={saving}>
                    {saving ? '保存中...' : '保存配置'}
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
