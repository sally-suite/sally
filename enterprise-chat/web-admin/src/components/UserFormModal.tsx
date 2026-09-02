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
import { createUser, updateUser } from '@/api/admin';
import type { UserRow } from '@/types';

const userSchema = z.object({
  email: z.string().min(1, '请输入邮箱').email('邮箱格式不正确'),
  name: z.string().optional(),
  password: z.string().min(6, '密码至少 6 位').optional(),
  isAdmin: z.boolean().default(false),
  enabled: z.boolean().default(true),
});

type UserFormValues = z.infer<typeof userSchema>;

export interface UserFormModalProps {
  open: boolean;
  editing: UserRow | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

export default function UserFormModal({ open, editing, onOpenChange, onSaved }: UserFormModalProps) {
  const [saving, setSaving] = useState(false);
  const form = useForm<UserFormValues>({
    resolver: zodResolver(userSchema),
    defaultValues: { email: '', name: '', password: '', isAdmin: false, enabled: true },
  });

  useEffect(() => {
    if (open) {
      form.reset(
        editing
          ? { email: editing.email, name: editing.name || '', password: '', isAdmin: editing.isAdmin, enabled: editing.enabled }
          : { email: '', name: '', password: '', isAdmin: false, enabled: true }
      );
    }
  }, [open, editing, form]);

  const onSubmit = async (values: UserFormValues) => {
    if (!editing && (!values.email || !values.password)) {
      toast.error('请输入邮箱与密码');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updateUser({
          id: editing.id,
          name: values.name,
          isAdmin: !!values.isAdmin,
          enabled: !!values.enabled,
          password: values.password || undefined,
        });
      } else {
        await createUser({
          email: values.email,
          password: values.password!,
          name: values.name,
          isAdmin: !!values.isAdmin,
          enabled: !!values.enabled,
        });
      }
      toast.success(editing ? '已更新' : '已创建');
      onSaved();
    } catch (e: any) {
      toast.error(e.message || '操作失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? '编辑用户' : '新增用户'}</DialogTitle>
          <DialogDescription>{editing ? '修改用户信息与权限。' : '创建一个新用户。'}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {!editing && (
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>邮箱</FormLabel>
                    <FormControl>
                      <Input placeholder="user@example.com" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>姓名</FormLabel>
                  <FormControl>
                    <Input placeholder="可选" {...field} />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{editing ? '重置密码（留空不修改）' : '密码'}</FormLabel>
                  <FormControl>
                    <Input type="password" placeholder="至少 6 位" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex items-center justify-between">
              <Label>管理员</Label>
              <Switch checked={form.watch('isAdmin')} onCheckedChange={(v) => form.setValue('isAdmin', !!v)} />
            </div>
            <div className="flex items-center justify-between">
              <Label>启用账号</Label>
              <Switch checked={form.watch('enabled')} onCheckedChange={(v) => form.setValue('enabled', !!v)} />
            </div>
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
