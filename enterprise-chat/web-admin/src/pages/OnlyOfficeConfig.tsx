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
import { cn } from '@/lib/utils';
import PageHeader from '@/components/PageHeader';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  getOnlyOfficeConfig,
  saveOnlyOfficeConfig,
  testOnlyOfficeConnection,
  type OnlyOfficeTestResult,
} from '@/api/admin';

const MASKED_SECRET = '******';

const onlyOfficeConfigSchema = z.object({
  publicUrl: z
    .string()
    .trim()
    .refine((v) => v === '' || /^https?:\/\//.test(v), 'Must be an http(s) URL'),
  internalUrl: z
    .string()
    .trim()
    .refine((v) => v === '' || /^https?:\/\//.test(v), 'Must be an http(s) URL'),
  dsInternalUrl: z
    .string()
    .trim()
    .refine((v) => v === '' || /^https?:\/\//.test(v), 'Must be an http(s) URL'),
  jwtSecret: z.string(),
});

type OnlyOfficeConfigValues = z.infer<typeof onlyOfficeConfigSchema>;

export default function OnlyOfficeConfig() {
  const { t } = useTranslation('onlyoffice');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<OnlyOfficeTestResult | null>(null);
  const [edition, setEdition] = useState<'developer' | 'enterprise'>('developer');
  const [jwtEnabled, setJwtEnabled] = useState(false);
  const [collaboration, setCollaboration] = useState(true);
  const [jwtSecretSet, setJwtSecretSet] = useState(false);
  const [effective, setEffective] = useState<{
    publicUrl: string;
    internalUrl: string;
    dsInternalUrl: string;
  } | null>(null);

  const form = useForm<OnlyOfficeConfigValues>({
    resolver: zodResolver(onlyOfficeConfigSchema),
    defaultValues: { publicUrl: '', internalUrl: '', dsInternalUrl: '', jwtSecret: '' },
  });

  useEffect(() => {
    (async () => {
      try {
        const res = await getOnlyOfficeConfig();
        const { stored, effective: eff } = res;
        setEdition(eff.edition === 'enterprise' ? 'enterprise' : 'developer');
        setJwtEnabled(eff.jwtEnabled);
        setCollaboration(Boolean(eff.collaboration));
        setJwtSecretSet(eff.jwtSecretSet);
        setEffective({
          publicUrl: eff.publicUrl,
          internalUrl: eff.internalUrl,
          dsInternalUrl: eff.dsInternalUrl,
        });
        // DB 未配置时展示 env 解析后的生效值（不写库，仅便于查看/再保存）
        form.reset({
          publicUrl: stored.publicUrl.trim() || eff.publicUrl,
          internalUrl: stored.internalUrl.trim() || eff.internalUrl,
          dsInternalUrl: stored.dsInternalUrl.trim() || eff.dsInternalUrl,
          jwtSecret: '',
        });
      } catch (e: any) {
        toast.error(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [form]);

  const handleSave = async (values: OnlyOfficeConfigValues) => {
    setSaving(true);
    try {
      const res = await saveOnlyOfficeConfig({
        edition,
        publicUrl: values.publicUrl,
        internalUrl: values.internalUrl,
        dsInternalUrl: values.dsInternalUrl,
        jwtEnabled: jwtEnabled ? 'true' : 'false',
        collaboration: collaboration ? 'true' : 'false',
        // 未修改密钥（仍为掩码/为空）时，服务端保留原值
        ...(values.jwtSecret.trim() && values.jwtSecret !== MASKED_SECRET
          ? { jwtSecret: values.jwtSecret }
          : {}),
      });
      setJwtSecretSet(Boolean(res?.jwtSecretSet));
      form.setValue('jwtSecret', '');
      toast.success(t('saved'));
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testOnlyOfficeConnection(form.getValues('publicUrl').trim() || undefined);
      // Older server builds omit the top-level `ok`; derive it from the probes.
      const ok = Boolean(
        (res as { ok?: boolean }).ok ??
          (res.publicUrl?.ok && (!res.dsInternalUrl || res.dsInternalUrl.ok))
      );
      setTestResult(res);
      if (ok) {
        toast.success(t('testOk'));
      } else {
        toast.error(t('testFail'));
      }
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="max-w-3xl p-6">
      <PageHeader title={t('title')} description={t('description')} />
      <Card>
        <CardContent className="pt-6">
          {loading ? (
            <p className="text-sm text-muted-foreground">{t('loading')}</p>
          ) : (
            <Form {...form}>
              <form onSubmit={form.handleSubmit(handleSave)} className="space-y-4">
                <div className="space-y-2">
                  <Label>{t('editionLabel')}</Label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(
                      [
                        {
                          value: 'developer',
                          label: t('editionDeveloper'),
                          desc: t('editionDeveloperDesc'),
                        },
                        {
                          value: 'enterprise',
                          label: t('editionEnterprise'),
                          desc: t('editionEnterpriseDesc'),
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setEdition(opt.value)}
                        className={cn(
                          'text-left rounded-lg border p-3 transition-colors',
                          edition === opt.value
                            ? 'border-primary bg-primary/5'
                            : 'border-border hover:bg-muted/50'
                        )}
                      >
                        <div className="text-sm font-medium">{opt.label}</div>
                        <div className="text-xs text-muted-foreground mt-1">{opt.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="publicUrl"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('publicUrl')}</FormLabel>
                        <FormControl>
                          <Input placeholder="http://localhost:8000" {...field} />
                        </FormControl>
                        <p className="text-xs text-muted-foreground">{t('publicUrlHint')}</p>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="internalUrl"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('internalUrl')}</FormLabel>
                        <FormControl>
                          <Input placeholder="http://app:3000（内置 DS + compose）" {...field} />
                        </FormControl>
                        <p className="text-xs text-muted-foreground">{t('internalUrlHint')}</p>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="dsInternalUrl"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('dsInternalUrl')}</FormLabel>
                        <FormControl>
                          <Input placeholder="http://onlyoffice" {...field} />
                        </FormControl>
                        <p className="text-xs text-muted-foreground">{t('dsInternalUrlHint')}</p>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormItem className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <Label>{t('jwtEnabled')}</Label>
                    <p className="text-sm text-muted-foreground">{t('jwtEnabledHint')}</p>
                  </div>
                  <Switch checked={jwtEnabled} onCheckedChange={setJwtEnabled} />
                </FormItem>

                <FormItem className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <Label>{t('collaborationLabel')}</Label>
                    <p className="text-sm text-muted-foreground">{t('collaborationHint')}</p>
                  </div>
                  <Switch checked={collaboration} onCheckedChange={setCollaboration} />
                </FormItem>

                {jwtEnabled && (
                  <div className="grid gap-4 lg:grid-cols-2">
                    <FormField
                      control={form.control}
                      name="jwtSecret"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t('jwtSecret')}</FormLabel>
                          <FormControl>
                            <Input
                              type="password"
                              placeholder={jwtSecretSet ? MASKED_SECRET : ''}
                              {...field}
                            />
                          </FormControl>
                          <p className="text-xs text-muted-foreground">
                            {jwtSecretSet ? t('jwtSecretSetHint') : t('jwtSecretHint')}
                          </p>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                )}

                {effective && (
                  <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground space-y-1">
                    <div className="font-medium text-foreground">{t('effectiveTitle')}</div>
                    <div>DS: {effective.publicUrl}</div>
                    <div>DS → App: {effective.internalUrl}</div>
                    <div>App → DS: {effective.dsInternalUrl}</div>
                  </div>
                )}

                {testResult && (
                  <div className="rounded-lg border p-3 text-sm space-y-1">
                    <div className={cn('font-medium', testResult.publicUrl.ok ? 'text-green-600' : 'text-red-500')}>
                      {t('testPublic')}: {testResult.publicUrl.ok ? 'OK' : 'FAIL'}{' '}
                      <span className="text-muted-foreground">({testResult.publicUrl.detail})</span>
                    </div>
                    {testResult.dsInternalUrl && (
                      <div className={cn('font-medium', testResult.dsInternalUrl.ok ? 'text-green-600' : 'text-red-500')}>
                        {t('testInternal')}: {testResult.dsInternalUrl.ok ? 'OK' : 'FAIL'}{' '}
                        <span className="text-muted-foreground">({testResult.dsInternalUrl.detail})</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
                  {t('refreshHint')}
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="flex items-end">
                    <Button type="button" variant="outline" disabled={testing} onClick={handleTest}>
                      {testing ? t('testing') : t('test')}
                    </Button>
                  </div>
                  <div className="flex items-end lg:justify-end">
                    <Button type="submit" disabled={saving}>
                      {saving ? t('saving') : t('save')}
                    </Button>
                  </div>
                </div>
              </form>
            </Form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
