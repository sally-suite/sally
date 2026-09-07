import { useEffect, useState, useCallback, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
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

const skillSchema = z.object({
  name: z.string().min(1, '请输入技能名称'),
  type: z.string().optional(),
  displayName: z.string().optional(),
  description: z.string().optional(),
  instruction: z.string().optional(),
});

type SkillFormValues = z.infer<typeof skillSchema>;

const LISTING_STATUS_LABEL: Record<string, string> = {
  pending: '待审核',
  approved: '已上架',
  rejected: '已驳回',
  deprecated: '已下架',
};

/** Skill Hub 审核/上架管理面板 */
function SkillHubPanel() {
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
      toast.error(e.message || '操作失败');
    } finally {
      setBusyId(null);
    }
  };

  const onApprove = (l: SkillListingRow) =>
    withBusy(l.skillId, () => approveSkillListing(l.skillId), '已通过审核并上架');

  const onReject = (l: SkillListingRow) => {
    const comment = window.prompt('请输入驳回原因（可选）', l.reviewComment || '');
    if (comment === null) return;
    withBusy(l.skillId, () => rejectSkillListing(l.skillId, comment || undefined), '已驳回');
  };

  const onUnpublish = (l: SkillListingRow) =>
    withBusy(l.skillId, () => unpublishSkillListing(l.skillId), '已下架');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          placeholder="搜索技能..."
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          className="max-w-xs"
        />
        <select
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          value={status}
          onChange={(e) => setStatus(e.target.value as SkillListingStatus)}
        >
          <option value="">全部状态</option>
          <option value="pending">待审核</option>
          <option value="approved">已上架</option>
          <option value="rejected">已驳回</option>
          <option value="deprecated">已下架</option>
        </select>
        <span className="text-sm text-muted-foreground">共 {total} 条</span>
      </div>

      {loading && listings.length === 0 ? (
        <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">加载中...</div>
      ) : listings.length === 0 ? (
        <div className="flex h-40 flex-col items-center justify-center text-sm text-muted-foreground">
          <Store className="mb-2 h-8 w-8 text-muted-foreground/60" />
          暂无上架记录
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
                      {LISTING_STATUS_LABEL[l.status] || l.status}
                    </Badge>
                    {l.isOfficial && <Badge variant="outline">官方</Badge>}
                    {l.directShow && l.status === 'approved' && (
                      <Badge variant="default" className="gap-1">
                        <Eye className="h-3 w-3" />
                        直显
                      </Badge>
                    )}
                  </div>
                  {l.skill.description && (
                    <p className="mt-1 truncate text-xs text-muted-foreground">{l.skill.description}</p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    提交人：{l.publisherEmail || '-'} · 安装 {l.installCount ?? 0} 次
                    {l.reviewComment ? ` · 审核意见：${l.reviewComment}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  {l.status === 'pending' && (
                    <>
                      <Button size="sm" disabled={busyId === l.skillId} onClick={() => onApprove(l)}>
                        <Check className="mr-1 h-4 w-4" />
                        通过
                      </Button>
                      <Button size="sm" variant="destructive" disabled={busyId === l.skillId} onClick={() => onReject(l)}>
                        <X className="mr-1 h-4 w-4" />
                        驳回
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
                            l.directShow ? '已取消直显' : '已开启直显（免安装显示在用户列表）')
                        }
                      >
                        {l.directShow ? <EyeOff className="mr-1 h-4 w-4" /> : <Eye className="mr-1 h-4 w-4" />}
                        {l.directShow ? '取消直显' : '直显'}
                      </Button>
                      <Button size="sm" variant="outline" disabled={busyId === l.skillId} onClick={() => onUnpublish(l)}>
                        <Ban className="mr-1 h-4 w-4" />
                        下架
                      </Button>
                    </>
                  )}
                  {(l.status === 'rejected' || l.status === 'deprecated') && (
                    <Button size="sm" variant="outline" disabled={busyId === l.skillId} onClick={() => onApprove(l)}>
                      <Check className="mr-1 h-4 w-4" />
                      重新上架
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
  const [tab, setTab] = useState<'manage' | 'hub'>('manage');
  const [skills, setSkills] = useState<SkillRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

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
        setIsNew(false);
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
      form.reset({ name: '', type: '', displayName: '', description: '', instruction: '' });
    } else if (selectedSkill) {
      form.reset({
        name: selectedSkill.name,
        type: selectedSkill.type || '',
        displayName: selectedSkill.displayName || '',
        description: selectedSkill.description || '',
        instruction: selectedSkill.instruction || '',
      });
    } else {
      form.reset({ name: '', type: '', displayName: '', description: '', instruction: '' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, isNew]);

  const handleSelect = (skill: SkillRow) => {
    setSelectedId(skill.id);
    setIsNew(false);
  };

  const handleNew = () => {
    setSelectedId(null);
    setIsNew(true);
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
      toast.success(isNew || !selectedSkill ? '技能已创建' : '技能已更新');
      setIsNew(false);
      setSelectedId(saved.id);
      await load();
    } catch (e: any) {
      toast.error(e.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!selectedSkill) return;
    setDeleting(true);
    try {
      await removeSkill(selectedSkill.id);
      toast.success('技能已删除');
      setSelectedId(null);
      setIsNew(false);
      await load();
    } catch (e: any) {
      toast.error(e.message || '删除失败');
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
        ? '已发布到 Skill Hub，并将直接显示在用户技能列表'
        : '已发布到 Skill Hub（用户需安装后使用）');
      setPublishTarget(null);
    } catch (e: any) {
      toast.error(e.message || '发布失败');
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
          技能管理
        </Button>
        <Button size="sm" variant={tab === 'hub' ? 'default' : 'ghost'} onClick={() => setTab('hub')}>
          <Rocket className="mr-1 h-4 w-4" />
          Skill Hub
        </Button>
      </div>

      {tab === 'hub' ? (
        <main className="flex-1 overflow-auto p-6">
          <h2 className="mb-1 text-xl font-semibold tracking-tight">Skill Hub 审核</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            审核用户提交上架的技能；通过的技能会出现在用户端 Skill Hub 中供其他用户安装。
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
            <h2 className="text-sm font-semibold">技能列表</h2>
            <p className="text-xs text-muted-foreground">共 {total} 个技能</p>
          </div>
          <Button size="sm" onClick={handleNew}>
            <Plus className="h-4 w-4" />
            新增
          </Button>
        </div>

        <div className="relative border-b p-3">
          <Search className="absolute left-5 top-5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="搜索技能..."
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            className="pl-8"
          />
        </div>

        <div className="flex-1 overflow-auto">
          {loading && skills.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">加载中...</div>
          ) : skills.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center text-sm text-muted-foreground">
              <Sparkles className="mb-2 h-8 w-8 text-muted-foreground/60" />
              暂无技能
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
          {isNew ? '新增技能' : selectedSkill ? '技能详情' : '技能管理'}
        </h2>
        <p className="mb-4 text-sm text-muted-foreground">
          {isNew
            ? '创建一个新的技能。'
            : selectedSkill
              ? '查看并编辑技能信息。'
              : '从左侧选择技能，或点击“新增”创建技能。'}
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
                        <FormLabel>技能名称 *</FormLabel>
                        <FormControl>
                          <Input placeholder="例如 document-writer" {...field} />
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
                        <FormLabel>文档类型</FormLabel>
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
                      <FormLabel>显示名称</FormLabel>
                      <FormControl>
                        <Input placeholder="可选" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>描述</FormLabel>
                      <FormControl>
                        <Input placeholder="简要描述技能用途" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="instruction"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>指令 / 系统提示</FormLabel>
                      <FormControl>
                        <textarea
                          className="flex min-h-[160px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                          placeholder="技能的行为指令、系统提示词..."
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
                          删除技能
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>确认删除该技能？</AlertDialogTitle>
                          <AlertDialogDescription>该操作不可撤销。</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>取消</AlertDialogCancel>
                          <AlertDialogAction onClick={onDelete}>删除</AlertDialogAction>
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
                        重置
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
                      title="发布到 Skill Hub 供其他用户安装"
                    >
                      <Rocket className="mr-2 h-4 w-4" />
                      发布到 Hub
                    </Button>
                    <Button type="submit" disabled={saving || (!isNew && !selectedSkill)}>
                      {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      {saving ? '保存中...' : '保存'}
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
            <DialogTitle>发布到 Skill Hub</DialogTitle>
            <DialogDescription>
              将「{publishTarget?.displayName || publishTarget?.name}」发布到 Skill Hub，供其他用户搜索安装。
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
              直接显示在所有用户的技能列表中（免安装）
              <span className="block text-xs text-muted-foreground">
                不勾选时，用户需要在 Skill Hub 中手动安装后才能使用。
              </span>
            </span>
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPublishTarget(null)}>取消</Button>
            <Button onClick={onConfirmPublish} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {saving ? '发布中...' : '发布'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </>
      )}
    </div>
  );
}

