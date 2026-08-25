import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  Card,
  CardContent,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import PageHeader from '@/components/PageHeader';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from '@/components/ui/form';
import { getConfig, saveConfig } from '@/api/admin';

const configSchema = z.object({
  site_name: z.string(),
  domain_name: z.string(),
  enable_regist: z.boolean().default(true),
});

type ConfigValues = z.infer<typeof configSchema>;

export default function Config() {
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const form = useForm<ConfigValues>({
    resolver: zodResolver(configSchema),
    defaultValues: { site_name: '', domain_name: '', enable_regist: true },
  });

  useEffect(() => {
    (async () => {
      try {
        const [site, domain, regist] = await Promise.all([
          getConfig('site_name'),
          getConfig('domain_name'),
          getConfig('enable_regist'),
        ]);
        form.reset({
          site_name: site?.value || '',
          domain_name: domain?.value || '',
          enable_regist: regist?.value === 'true',
        });
      } catch (e: any) {
        toast.error(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [form]);

  const onSubmit = async (values: ConfigValues) => {
    setSaving(true);
    try {
      await saveConfig('site_name', values.site_name || ' ');
      await saveConfig('domain_name', values.domain_name || ' ');
      await saveConfig('enable_regist', values.enable_regist ? 'true' : 'false');
      toast.success('配置已保存');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl p-6">
      <PageHeader title="站点配置" description="管理站点名称、域名与注册策略" />
      <Card>
        <CardContent className="pt-6">
          {loading ? (
            <p className="text-sm text-muted-foreground">加载中...</p>
          ) : (
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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
                <Button type="submit" disabled={saving}>
                  {saving ? '保存中...' : '保存配置'}
                </Button>
              </form>
            </Form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
