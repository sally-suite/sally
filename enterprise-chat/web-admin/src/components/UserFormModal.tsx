import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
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

type UserFormValues = z.infer<ReturnType<typeof buildUserSchema>>;

/** schema 工厂：校验消息使用当前语言 */
const buildUserSchema = (t: (key: string) => string) =>
  z.object({
    email: z.string().min(1, t('emailRequired')).email(t('emailInvalid')),
    name: z.string().optional(),
    password: z.string().refine((v) => !v || v.length >= 6, t('passwordMin')),
    isAdmin: z.boolean().default(false),
    enabled: z.boolean().default(true),
  });

export interface UserFormModalProps {
  open: boolean;
  editing: UserRow | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

export default function UserFormModal({ open, editing, onOpenChange, onSaved }: UserFormModalProps) {
  const { t } = useTranslation(['users', 'common']);
  const [saving, setSaving] = useState(false);
  const form = useForm<UserFormValues>({
    resolver: zodResolver(buildUserSchema(t)),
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
      toast.error(t('emailAndPasswordRequired'));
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
      toast.success(editing ? t('updated') : t('created'));
      onSaved();
    } catch (e: any) {
      toast.error(e.message || t('opFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? t('editTitle') : t('addTitle')}</DialogTitle>
          <DialogDescription>{editing ? t('editDesc') : t('addDesc')}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {!editing && (
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('emailLabel')}</FormLabel>
                    <FormControl>
                      <Input placeholder={t('emailPlaceholder')} {...field} />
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
                  <FormLabel>{t('nameLabel')}</FormLabel>
                  <FormControl>
                    <Input placeholder={t('namePlaceholder')} {...field} />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{editing ? t('resetPasswordLabel') : t('passwordLabel')}</FormLabel>
                  <FormControl>
                    <Input type="password" placeholder={t('passwordPlaceholder')} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex items-center justify-between">
              <Label>{t('isAdmin')}</Label>
              <Switch checked={form.watch('isAdmin')} onCheckedChange={(v) => form.setValue('isAdmin', !!v)} />
            </div>
            <div className="flex items-center justify-between">
              <Label>{t('enabledAccount')}</Label>
              <Switch checked={form.watch('enabled')} onCheckedChange={(v) => form.setValue('enabled', !!v)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common:cancel')}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? t('saving') : t('common:save')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
