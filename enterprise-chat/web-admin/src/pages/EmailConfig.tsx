import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import PageHeader from '@/components/PageHeader';
import { getEmailConfig, saveEmailConfig, testEmailConfig } from '@/api/admin';

const MASKED_PASSWORD = '******';

const emailConfigSchema = z.object({
  host: z.string().trim().min(1),
  port: z.coerce.number().int().min(1).max(65535),
  secure: z.boolean(),
  user: z.string().trim().default(''),
  pass: z.string().default(''),
  from: z.string().trim().min(1),
  subjectPrefix: z.string().trim().default(''),
  test_to: z.string().trim().default(''),
});

type EmailConfigValues = z.infer<typeof emailConfigSchema>;

const DEFAULT_SMTP: EmailConfigValues = {
  host: '',
  port: 25,
  secure: false,
  user: '',
  pass: '',
  from: '',
  subjectPrefix: '',
  test_to: '',
};

export default function EmailConfig() {
  const { t } = useTranslation('emailConfig');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [hasSavedPassword, setHasSavedPassword] = useState(false);

  const form = useForm<EmailConfigValues>({
    resolver: zodResolver(emailConfigSchema),
    defaultValues: DEFAULT_SMTP,
  });

  useEffect(() => {
    (async () => {
      try {
        const cfg = await getEmailConfig();
        setEnabled(cfg.enabled);
        setHasSavedPassword(cfg.hasPassword);
        form.reset({
          host: cfg.smtp?.host || '',
          port: Number(cfg.smtp?.port) || 25,
          secure: Boolean(cfg.smtp?.secure),
          user: cfg.smtp?.user || '',
          pass: cfg.hasPassword ? MASKED_PASSWORD : '',
          from: cfg.smtp?.from || '',
          subjectPrefix: cfg.subjectPrefix || '',
          test_to: '',
        });
      } catch (e: any) {
        toast.error(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [form]);

  const buildSmtp = (values: EmailConfigValues) => ({
    host: values.host.trim(),
    port: Number(values.port) || 25,
    secure: values.secure,
    user: values.user.trim(),
    // 未修改密码（仍为掩码）时，服务端会保留原值
    pass: values.pass === MASKED_PASSWORD ? MASKED_PASSWORD : values.pass,
    from: values.from.trim(),
  });

  const handleSave = async (values: EmailConfigValues) => {
    setSaving(true);
    try {
      await saveEmailConfig(
        enabled,
        buildSmtp(values),
        values.subjectPrefix.trim(),
      );
      setHasSavedPassword(values.pass === MASKED_PASSWORD || Boolean(values.pass));
      toast.success(t('saved'));
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    const values = form.getValues();
    if (!values.test_to.trim()) {
      toast.error(t('testToRequired'));
      return;
    }
    // 先保存当前表单，确保测试用的是最新配置
    setTesting(true);
    try {
      const ok = await form.trigger(['host', 'port', 'from']);
      if (!ok) return;
      await saveEmailConfig(
        enabled,
        buildSmtp(values),
        values.subjectPrefix.trim(),
      );
      await testEmailConfig(values.test_to.trim());
      toast.success(t('testSent'));
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="max-w-3xl p-6">
      <PageHeader title={t('title')} description={t('desc')} />
      <Card>
        <CardContent className="pt-6">
          {loading ? (
            <p className="text-sm text-muted-foreground">{t('loading')}</p>
          ) : (
            <Form {...form}>
              <form onSubmit={form.handleSubmit(handleSave)} className="space-y-4">
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <Label>{t('enableChannel')}</Label>
                    <p className="text-sm text-muted-foreground">{t('enableChannelDesc')}</p>
                  </div>
                  <Switch checked={enabled} onCheckedChange={setEnabled} />
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="subjectPrefix"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('subjectPrefix')}</FormLabel>
                        <FormControl>
                          <Input placeholder="AI Office" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="host"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('smtpHost')}</FormLabel>
                        <FormControl>
                          <Input placeholder="smtp.internal.corp" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="port"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('smtpPort')}</FormLabel>
                        <FormControl>
                          <Input type="number" placeholder="25" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="user"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('smtpUser')}</FormLabel>
                        <FormControl>
                          <Input placeholder={t('smtpUserPh')} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="pass"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('smtpPass')}</FormLabel>
                        <FormControl>
                          <Input
                            type="password"
                            placeholder={hasSavedPassword ? t('smtpPassKeep') : t('smtpPassPh')}
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="from"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('smtpFrom')}</FormLabel>
                        <FormControl>
                          <Input placeholder="AI Office <ai-office@example.corp>" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="secure"
                    render={({ field }) => (
                      <FormItem className="flex items-center justify-between rounded-lg border p-3">
                        <div>
                          <Label>{t('smtpSecure')}</Label>
                          <p className="text-sm text-muted-foreground">{t('smtpSecureDesc')}</p>
                        </div>
                        <FormControl>
                          <Switch checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>

                <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
                  {t('intranetHint')}
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="test_to"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('testTo')}</FormLabel>
                        <FormControl>
                          <Input placeholder="you@example.corp" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="flex items-end">
                    <Button type="button" variant="outline" disabled={testing} onClick={handleTest}>
                      {testing ? t('testing') : t('testSend')}
                    </Button>
                  </div>
                </div>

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
