import { useEffect, useState, useCallback, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Plus, Search, Loader2, Trash2, Sparkles, Rocket, Check, X, Ban, Store, Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DocTypeSelect } from '@/components/DocTypeSelect';
import { fetchSkills, addSkill, removeSkill,
  fetchSkillListings, publishSkillToStore, approveSkillListing, rejectSkillListing, unpublishSkillListing,
  setSkillDirectShow,
} from '@/api/admin';
import type { SkillRow, SkillListingRow, SkillListingStatus } from '@/types';

type SkillFormValues = {
  name: string;
  type?: string;
  displayName?: string;
  description?: string;
  instruction?: string;
};

// 上架状态 → i18n key 映射（label 通过 t() 解析）
const LISTING_STATUS_KEY: Record<string, string> = {
  pending: 'statusPending',
  approved: 'statusApproved',
  rejected: 'statusRejected',
  deprecated: 'statusDeprecated',
};

/** Skill Hub 审核/上架管理面板 */
function SkillHubPanel() {
  const { t } = useTranslation('skills');
  const [listings, setListings] = useState<SkillListingRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<SkillListingStatus>('');
  const [keyword, setKeyword] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchSkillListings({ status: status || undefined, keyword: keyword.trim() });
      setListings(res.list);
      setTotal(res.total);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [status, keyword]);

  useEffect(() => {
    load();
  }, [load]);

  const withBusy = async (id: number, fn: () => Promise<any>, okMsg: string) => {
    setBusyId(id);
    try {
      await fn();
      toast.success(okMsg);
      await load();
    } catch (e: any) {
      toast.error(e.message || t('opFailed'));
    } finally {
      setBusyId(null);
    }
  };

  const onApprove = (l: SkillListingRow) =>
    withBusy(l.skillId, () => approveSkillListing(l.skillId), t('approvedToast'));

  const onReject = (l: SkillListingRow) => {
    const comment = window.prompt(t('rejectPrompt'), l.reviewComment || '');
    if (comment === null) return;
    withBusy(l.skillId, () => rejectSkillListing(l.skillId, comment || undefined), t('rejectedToast'));
  };

  const onUnpublish = (l: SkillListingRow) =>
    withBusy(l.skillId, () => unpublishSkillListing(l.skillId), t('unpublishedToast'));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          placeholder={t('searchPlaceholder')}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          className="max-w-xs"
        />
        <select
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          value={status}
          onChange={(e) => setStatus(e.target.value as SkillListingStatus)}
        >
          <option value="">{t('statusAll')}</option>
          <option value="pending">{t('statusPending')}</option>
          <option value="approved">{t('statusApproved')}</option>
          <option value="rejected">{t('statusRejected')}</option>
          <option value="deprecated">{t('statusDeprecated')}</option>
        </select>
        <span className="text-sm text-muted-foreground">{t('totalEntries', { count: total })}</span>
      </div>

      {loading && listings.length === 0 ? (
        <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">{t('loading')}</div>
      ) : listings.length === 0 ? (
        <div className="flex h-40 flex-col items-center justify-center text-sm text-muted-foreground">
          <Store className="mb-2 h-8 w-8 text-muted-foreground/60" />
          {t('emptyListings')}
        </div>
      ) : (
        <div className="space-y-2">
          {listings.map((l) => (
            <Card key={l.id}>
              <CardContent className="flex flex-wrap items-start justify-between gap-3 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium">
                      {l.skill.displayName || l.skill.name}
                    </p>
                    {l.skill.type && <Badge variant="secondary">{l.skill.type}</Badge>}
                    <Badge
                      variant={
                        l.status === 'approved' ? 'default' :
                        l.status === 'pending' ? 'outline' : 'destructive'
                      }
                    >
                      {t(LISTING_STATUS_KEY[l.status] || l.status)}
                    </Badge>
                    {l.isOfficial && <Badge variant="outline">{t('official')}</Badge>}
                    {l.directShow && l.status === 'approved' && (
                      <Badge variant="default" className="gap-1">
                        <Eye className="h-3 w-3" />
                        {t('directShowBadge')}
                      </Badge>
                    )}
                  </div>
                  {l.skill.description && (
                    <p className="mt-1 truncate text-xs text-muted-foreground">{l.skill.description}</p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t('submittedBy', { name: l.publisherEmail || '-', count: l.installCount ?? 0 })}
                    {l.reviewComment ? ` · ${t('reviewCommentLabel', { comment: l.reviewComment })}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  {l.status === 'pending' && (
                    <>
                      <Button size="sm" disabled={busyId === l.skillId} onClick={() => onApprove(l)}>
                        <Check className="mr-1 h-4 w-4" />
                        {t('approve')}
                      </Button>
                      <Button size="sm" variant="destructive" disabled={busyId === l.skillId} onClick={() => onReject(l)}>
                        <X className="mr-1 h-4 w-4" />
                        {t('reject')}
                      </Button>
                    </>
                  )}
                  {l.status === 'approved' && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === l.skillId}
                        onClick={() =>
                          withBusy(l.skillId, () => setSkillDirectShow(l.skillId, !l.directShow),
                            l.directShow ? t('directShowOffToast') : t('directShowOnToast'))
                        }
                      >
                        {l.directShow ? <EyeOff className="mr-1 h-4 w-4" /> : <Eye className="mr-1 h-4 w-4" />}
                        {l.directShow ? t('directShowOff') : t('directShowOn')}
                      </Button>
                      <Button size="sm" variant="outline" disabled={busyId === l.skillId} onClick={() => onUnpublish(l)}>
                        <Ban className="mr-1 h-4 w-4" />
                        {t('unpublish')}
                      </Button>
                    </>
                  )}
                  {(l.status === 'rejected' || l.status === 'deprecated') && (
                    <Button size="sm" variant="outline" disabled={busyId === l.skillId} onClick={() => onApprove(l)}>
                      <Check className="mr-1 h-4 w-4" />
                      {t('republish')}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Skills() {
  const { t } = useTranslation('skills');
  const [tab, setTab] = useState<'manage' | 'hub'>('manage');
  const [skills, setSkills] = useState<SkillRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [isNew, setIsNew] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // 校验消息随语言变化，schema 在组件内构建
  const skillSchema = z.object({
    name: z.string().min(1, t('nameRequired')),
    type: z.string().optional(),
    displayName: z.string().optional(),
    description: z.string().optional(),
    instruction: z.string().optional(),
  });

  const form = useForm<SkillFormValues>({
    resolver: zodResolver(skillSchema),
    defaultValues: { name: '', type: '', displayName: '', description: '', instruction: '' },
  });

  const selectedSkill = useMemo(
    () => skills.find((s) => s.id === selectedId) || null,
    [skills, selectedId]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchSkills(keyword, 0, 100);
      setSkills(res.list);
      setTotal(res.total);
      if (selectedId && !res.list.some((s) => s.id === selectedId)) {
        setSelectedId(null);
        setIsNew(true);
      }
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [keyword, selectedId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (isNew) {
      // 仅在“新建”且未选中任何技能时清空表单（避免覆盖用户正在输入的内容）
      if (!selectedId) {
        form.reset({ name: '', type: '', displayName: '', description: '', instruction: '' });
      }
    } else if (selectedSkill) {
      form.reset({
        name: selectedSkill.name,
        type: selectedSkill.type || '',
        displayName: selectedSkill.displayName || '',
        description: selectedSkill.description || '',
        instruction: selectedSkill.instruction || '',
      });
    }
    // selectedId 有值但 selectedSkill 还没加载出来时（新建保存后的短暂间隙），
    // 保留当前表单内容，等列表加载完成由 selectedSkill 变化触发回填。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, isNew, selectedSkill?.id]);

  const handleSelect = (skill: SkillRow) => {
    setSelectedId(skill.id);
    setIsNew(false);
  };

  const handleNew = () => {
    setSelectedId(null);
    setIsNew(true);
    // 显式清空表单（含文档类型），保证新建从空白开始
    form.reset({ name: '', type: '', displayName: '', description: '', instruction: '' });
  };

  const onSubmit = async (values: SkillFormValues) => {
    setSaving(true);
    try {
      const payload: {
        id?: number;
        name: string;
        type?: string;
        displayName?: string;
        description?: string;
        instruction?: string;
      } = {
        name: values.name,
        type: values.type || undefined,
        displayName: values.displayName || undefined,
        description: values.description || undefined,
        instruction: values.instruction || undefined,
      };
      if (!isNew && selectedSkill) {
        payload.id = selectedSkill.id;
      }
      const saved = await addSkill(payload);
      toast.success(isNew || !selectedSkill ? t('created') : t('updated'));
      setIsNew(false);
      setSelectedId(saved.id);
      // 用保存后的数据回填表单（含文档类型），
      // 避免在列表加载完成前表单被误认为丢失了内容
      form.reset({
        name: saved.name || '',
        type: saved.type || '',
        displayName: saved.displayName || '',
        description: saved.description || '',
        instruction: saved.instruction || '',
      });
      await load();
    } catch (e: any) {
      toast.error(e.message || t('saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!selectedSkill) return;
    setDeleting(true);
    try {
      await removeSkill(selectedSkill.id);
      toast.success(t('deleted'));
      setSelectedId(null);
      setIsNew(true);
      await load();
    } catch (e: any) {
      toast.error(e.message || t('deleteFailed'));
    } finally {
      setDeleting(false);
    }
  };

  const [publishTarget, setPublishTarget] = useState<SkillRow | null>(null);
  const [publishDirectShow, setPublishDirectShow] = useState(false);

  const onConfirmPublish = async () => {
    if (!publishTarget) return;
    setSaving(true);
    try {
      await publishSkillToStore(publishTarget.id, publishDirectShow);
      toast.success(publishDirectShow
        ? t('publishDirectToast')
        : t('publishToast'));
      setPublishTarget(null);
    } catch (e: any) {
      toast.error(e.message || t('publishFailed'));
    } finally {
      setSaving(false);
    }
  };

  const listTitle = (skill: SkillRow) => skill.displayName || skill.name;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Tab bar */}
      <div className="flex items-center gap-2 border-b bg-background px-4 py-2">
        <Button size="sm" variant={tab === 'manage' ? 'default' : 'ghost'} onClick={() => setTab('manage')}>
          {t('tabManage')}
        </Button>
        <Button size="sm" variant={tab === 'hub' ? 'default' : 'ghost'} onClick={() => setTab('hub')}>
          <Rocket className="mr-1 h-4 w-4" />
          Skill Hub
        </Button>
      </div>

      {tab === 'hub' ? (
        <main className="flex-1 overflow-auto p-6">
          <h2 className="mb-1 text-xl font-semibold tracking-tight">{t('hubTitle')}</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            {t('hubDesc')}
          </p>
          <SkillHubPanel />
        </main>
      ) : (
      <>
      <div className="flex flex-1 overflow-hidden">
      {/* Left: skill list */}
      <aside className="flex w-72 shrink-0 flex-col border-r bg-background">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold">{t('listTitle')}</h2>
            <p className="text-xs text-muted-foreground">{t('totalCount', { count: total })}</p>
          </div>
          <Button size="sm" onClick={handleNew}>
            <Plus className="h-4 w-4" />
            {t('create')}
          </Button>
        </div>

        <div className="relative border-b p-3">
          <Search className="absolute left-5 top-5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder={t('searchPlaceholder')}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            className="pl-8"
          />
        </div>

        <div className="flex-1 overflow-auto">
          {loading && skills.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">{t('loading')}</div>
          ) : skills.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center text-sm text-muted-foreground">
              <Sparkles className="mb-2 h-8 w-8 text-muted-foreground/60" />
              {t('empty')}
            </div>
          ) : (
            skills.map((skill) => (
              <button
                key={skill.id}
                onClick={() => handleSelect(skill)}
                className={`flex w-full items-center justify-between gap-2 border-b px-4 py-3 text-left transition-colors hover:bg-accent ${
                  selectedId === skill.id ? 'bg-accent' : ''
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{listTitle(skill)}</p>
                  {skill.description && (
                    <p className="truncate text-xs text-muted-foreground">{skill.description}</p>
                  )}
                </div>
                {skill.type && <Badge variant="secondary" className="shrink-0">{skill.type}</Badge>}
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Right: skill detail / edit form */}
      <main className="flex-1 overflow-auto p-6">
        <h2 className="mb-1 text-xl font-semibold tracking-tight">
          {isNew ? t('titleNew') : selectedSkill ? t('titleDetail') : t('titleDefault')}
        </h2>
        <p className="mb-4 text-sm text-muted-foreground">
          {isNew
            ? t('descNew')
            : selectedSkill
              ? t('descDetail')
              : t('descEmpty')}
        </p>

        <Card className="max-w-3xl">
          <CardContent className="pt-6">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('nameLabel')}</FormLabel>
                        <FormControl>
                          <Input placeholder={t('namePlaceholder')} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="type"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('typeLabel')}</FormLabel>
                        <FormControl>
                          <DocTypeSelect value={field.value || ''} onChange={field.onChange} />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="displayName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('displayNameLabel')}</FormLabel>
                      <FormControl>
                        <Input placeholder={t('optional')} {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('descriptionLabel')}</FormLabel>
                      <FormControl>
                        <Input placeholder={t('descriptionPlaceholder')} {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="instruction"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('instructionLabel')}</FormLabel>
                      <FormControl>
                        <textarea
                          className="flex min-h-[160px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                          placeholder={t('instructionPlaceholder')}
                          {...field}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <div className="flex items-center justify-between pt-2">
                  {selectedSkill && !isNew ? (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button type="button" variant="destructive" disabled={deleting}>
                          {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          <Trash2 className="mr-2 h-4 w-4" />
                          {t('deleteSkill')}
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{t('deleteTitle')}</AlertDialogTitle>
                          <AlertDialogDescription>{t('deleteDesc')}</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>{t('common:cancel')}</AlertDialogCancel>
                          <AlertDialogAction onClick={onDelete}>{t('common:delete')}</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  ) : (
                    <span />
                  )}

                  <div className="flex gap-2">
                    {(isNew || selectedSkill) && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          if (isNew) {
                            setIsNew(false);
                            setSelectedId(null);
                          } else if (selectedSkill) {
                            form.reset({
                              name: selectedSkill.name,
                              type: selectedSkill.type || '',
                              displayName: selectedSkill.displayName || '',
                              description: selectedSkill.description || '',
                              instruction: selectedSkill.instruction || '',
                            });
                          }
                        }}
                      >
                        {t('reset')}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      disabled={saving || !selectedSkill || isNew}
                      onClick={() => {
                        setPublishDirectShow(false);
                        setPublishTarget(selectedSkill);
                      }}
                      title={t('publishToHubHint')}
                    >
                      <Rocket className="mr-2 h-4 w-4" />
                      {t('publishToHub')}
                    </Button>
                    <Button type="submit" disabled={saving || (!isNew && !selectedSkill)}>
                      {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      {saving ? t('saving') : t('save')}
                    </Button>
                  </div>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      </main>
      </div>

      {/* Publish-to-hub confirm dialog */}
      <Dialog open={!!publishTarget} onOpenChange={(o) => !o && setPublishTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('publishTitle')}</DialogTitle>
            <DialogDescription>
              {t('publishDesc', { name: publishTarget?.displayName || publishTarget?.name })}
            </DialogDescription>
          </DialogHeader>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4"
              checked={publishDirectShow}
              onChange={(e) => setPublishDirectShow(e.target.checked)}
            />
            <span>
              {t('directShowLabel')}
              <span className="block text-xs text-muted-foreground">
                {t('directShowDesc')}
              </span>
            </span>
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPublishTarget(null)}>{t('common:cancel')}</Button>
            <Button onClick={onConfirmPublish} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {saving ? t('publishing') : t('publish')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </>
      )}
    </div>
  );
}

