import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { addModel } from '@/api/admin';
import type { ModelRow } from '@/types';

const modelSchema = z.object({
  provider: z.string().min(1, '请输入 Provider'),
  model: z.string().min(1, '请输入模型名'),
  name: z.string().optional(),
  baseUrl: z.string().min(1, '请输入 Base URL'),
  apiKey: z.string().min(1, '请输入 API Key'),
});

type ModelFormValues = z.infer<typeof modelSchema>;

export interface ModelFormModalProps {
  open: boolean;
  editing: ModelRow | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

export default function ModelFormModal({ open, editing, onOpenChange, onSaved }: ModelFormModalProps) {
  const [saving, setSaving] = useState(false);
  const form = useForm<ModelFormValues>({
    resolver: zodResolver(modelSchema),
    defaultValues: { provider: '', model: '', name: '', baseUrl: '', apiKey: '' },
  });

  useEffect(() => {
    if (open) {
      form.reset(
        editing
          ? { provider: editing.provider, model: editing.model, name: editing.name || '', baseUrl: editing.baseUrl || '', apiKey: editing.apiKey || '' }
          : { provider: '', model: '', name: '', baseUrl: '', apiKey: '' }
      );
    }
  }, [open, editing, form]);

  const onSubmit = async (values: ModelFormValues) => {
    setSaving(true);
    try {
      await addModel(editing ? { ...values, id: editing.id } : values);
      toast.success('已保存');
      onSaved();
    } catch (e: any) {
      toast.error(e.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? '编辑模型' : '新增模型'}</DialogTitle>
          <DialogDescription>配置模型名称、接入地址与密钥。</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="provider"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Provider</FormLabel>
                  <FormControl>
                    <Input placeholder="openai / deepseek / siliconflow / custom" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="model"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>模型名</FormLabel>
                  <FormControl>
                    <Input placeholder="deepseek-chat" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>显示名称</FormLabel>
                  <FormControl>
                    <Input placeholder="可选" {...field} />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="baseUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Base URL</FormLabel>
                  <FormControl>
                    <Input placeholder="https://api.deepseek.com" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="apiKey"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>API Key</FormLabel>
                  <FormControl>
                    <Input type="password" placeholder="sk-..." {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                取消
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? '保存中...' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
