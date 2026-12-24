import { useEffect, useState, useCallback, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import {
  Plus, Search, Loader2, Trash2, Bot, X, Rocket,
  ShieldCheck, ShieldX, PackageOpen,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent } from '@/components/ui/card';
import {
  Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription,
} from '@/components/ui/form';
import { AvatarPicker } from '@/components/AvatarPicker';
import { ToolPicker } from '@/components/ToolPicker';
import { DocTypeSelect } from '@/components/DocTypeSelect';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  fetchAgents, addAgent, updateAgent, removeAgent, approveAgent, rejectAgent, unpublishAgent,
} from '@/api/admin';
import type { AgentRow, AgentListingStatus } from '@/types';

type AgentFormValues = {
  avatar: string;
  type: string;
  name: string;
  description: string;
  introduce: string;
  instruction: string;
  version: string;
  tools: string[];
};

// 状态 → i18n key 映射（label 通过 t() 解析，跟随语言切换）
const STATUS_KEY: Record<AgentListingStatus, string> = {
  '': 'statusUnlisted',
  pending: 'statusPending',
  approved: 'statusApproved',
  rejected: 'statusRejected',
  deprecated: 'statusDeprecated',
};

const STATUS_VARIANT: Record<AgentListingStatus, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  '': 'outline',
  pending: 'secondary',
  approved: 'default',
  rejected: 'destructive',
  deprecated: 'outline',
};

/* 头像通过 AvatarPicker 组件选择（Emoji 或上传图片 base64） */
/* 文档类型通过共享的 DocTypeSelect 组件选择（见 components/DocTypeSelect.tsx） */

const DEFAULT_FORM = { avatar: '🤖', type: 'doc', name: '', description: '', introduce: '', instruction: '', version: '1.0', tools: [] as string[] };

export default function Agents() {
  const { t } = useTranslation('agents');
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<AgentListingStatus | 'all' | 'unlisted'>('all');
  const [sourceFilter, setSourceFilter] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [isNew, setIsNew] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [publishOnCreate, setPublishOnCreate] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewMode, setReviewMode] = useState<'approve' | 'reject'>('approve');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewing, setReviewing] = useState(false);

  // 校验消息随语言变化，schema 在组件内构建
  const agentSchema = z.object({
    avatar: z.string(),
    type: z.string().min(1, t('typeRequired')),
    name: z
      .string()
      .min(2, t('nameMin'))
      .refine((v) => !/\s/.test(v), t('nameNoSpace')),
    description: z.string().min(2, t('descMin')),
    introduce: z.string(),
    instruction: z.string().min(1, t('instructionRequired')),
    version: z.string(),
    tools: z.array(z.string()),
  });

  const form = useForm<AgentFormValues>({
    resolver: zodResolver(agentSchema),
    defaultValues: DEFAULT_FORM,
  });

  const selectedAgent = useMemo(
    () => agents.find((a) => a.id === selectedId) || null,
    [agents, selectedId]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // 'all' → 后端空字符串（不过滤）；'unlisted' → 未上架（后端单独处理）
      const res = await fetchAgents(keyword, statusFilter === 'all' ? '' : statusFilter, sourceFilter, 0, 500);
      setAgents(res.list);
      setTotal(res.total);
      if (selectedId && !res.list.some((a) => a.id === selectedId)) {
        setSelectedId(null);
        setIsNew(true);
      }
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [keyword, statusFilter, sourceFilter, selectedId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (isNew) {
      form.reset(DEFAULT_FORM);
      setPublishOnCreate(false);
    } else if (selectedAgent) {
      form.reset({
        avatar: selectedAgent.avatar || '🤖',
        type: selectedAgent.type || 'doc',
        name: selectedAgent.name || '',
        description: selectedAgent.description || '',
        introduce: selectedAgent.introduce || '',
        instruction: selectedAgent.instruction || '',
        version: selectedAgent.version || '1.0',
        tools: selectedAgent.tools || [],
      });
    } else {
      form.reset(DEFAULT_FORM);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, isNew]);

  const handleSelect = (agent: AgentRow) => {
    setSelectedId(agent.id);
    setIsNew(false);
  };

  const handleNew = () => {
    setSelectedId(null);
    setIsNew(true);
  };

  const onSubmit = async (values: AgentFormValues) => {
    setSaving(true);
    try {
      const payload = {
        avatar: values.avatar || '🤖',
        type: values.type || 'doc',
        name: values.name,
        description: values.description,
        introduce: values.introduce,
        instruction: values.instruction,
        version: values.version || '1.0',
        tools: values.tools || [],
        publishToStore: isNew ? publishOnCreate : false,
      };
      if (isNew || !selectedAgent) {
        const saved = await addAgent(payload);
        toast.success(t('created'));
        setIsNew(false);
        setSelectedId(saved.id);
      } else {
        await updateAgent({ ...payload, id: selectedAgent.id });
        toast.success(t('updated'));
      }
      await load();
    } catch (e: any) {
      toast.error(e.message || t('saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!selectedAgent) return;
    setDeleting(true);
    try {
      await removeAgent(selectedAgent.id);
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

  const openReview = (mode: 'approve' | 'reject') => {
    setReviewMode(mode);
    setReviewComment('');
    setReviewOpen(true);
  };

  const onReview = async () => {
    if (!selectedAgent) return;
    setReviewing(true);
    try {
      if (reviewMode === 'approve') {
        await approveAgent(selectedAgent.id, reviewComment.trim());
        toast.success(t('approvedToast'));
      } else {
        await rejectAgent(selectedAgent.id, reviewComment.trim());
        toast.success(t('rejectedToast'));
      }
      setReviewOpen(false);
      await load();
    } catch (e: any) {
      toast.error(e.message || t('opFailed'));
    } finally {
      setReviewing(false);
    }
  };

  const onUnpublish = async () => {
    if (!selectedAgent) return;
    try {
      await unpublishAgent(selectedAgent.id);
      toast.success(t('unpublishedToast'));
      await load();
    } catch (e: any) {
      toast.error(e.message || t('unpublishFailed'));
    }
  };


  const agentStatus = (selectedAgent?.listingStatus as AgentListingStatus) || '';
  const statusLabel = t(STATUS_KEY[agentStatus]);
  const statusVariant = STATUS_VARIANT[agentStatus];

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left: agent list */}
      <aside className="flex w-80 shrink-0 flex-col border-r bg-background">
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

        <div className="flex flex-wrap gap-1 border-b p-2">
          {(['all', 'unlisted', 'pending', 'approved', 'rejected', 'deprecated'] as (AgentListingStatus | 'all' | 'unlisted')[]).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
                statusFilter === s ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'
              }`}
            >
              {t(s === 'all' ? 'statusAll' : s === 'unlisted' ? 'statusUnlisted' : STATUS_KEY[s])}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-auto">
          {loading && agents.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">{t('common:loading')}</div>
          ) : agents.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center text-sm text-muted-foreground">
              <Bot className="mb-2 h-8 w-8 text-muted-foreground/60" />
              {t('empty')}
            </div>
          ) : (
            agents.map((agent) => {
              const st = (agent.listingStatus as AgentListingStatus) || '';
              return (
                <button
                  key={agent.id}
                  onClick={() => handleSelect(agent)}
                  className={`flex w-full items-center gap-3 border-b px-4 py-3 text-left transition-colors hover:bg-accent ${
                    selectedId === agent.id ? 'bg-accent' : ''
                  }`}
                >
                  {agent.avatar?.startsWith('data:image') ? (
                    <img src={agent.avatar} alt="" className="h-6 w-6 shrink-0 rounded object-cover" />
                  ) : (
                    <span className="text-xl leading-none">{agent.avatar || '🤖'}</span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{agent.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {agent.isOfficial ? t('official') : agent.owner || t('unknown')}
                    </p>
                  </div>
                  <Badge variant={STATUS_VARIANT[st]} className="shrink-0">
                    {t(STATUS_KEY[st])}
                  </Badge>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right: detail / edit */}
      <main className="flex-1 overflow-auto p-6">
        <div className="mb-1 flex items-center gap-3">
          <h2 className="text-xl font-semibold tracking-tight">
            {isNew ? t('titleNew') : selectedAgent ? t('titleAgent', { name: selectedAgent.name }) : t('titleDefault')}
          </h2>
          {selectedAgent && !isNew && (
            <Badge variant={statusVariant}>{statusLabel}</Badge>
          )}
        </div>
        <p className="mb-4 text-sm text-muted-foreground">
          {isNew
            ? t('descNew')
            : selectedAgent
              ? t('descAgent')
              : t('descEmpty')}
        </p>

        <Card className="max-w-3xl">
          <CardContent className="pt-6">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                {/* Avatar (emoji / image) */}
                <FormField
                  control={form.control}
                  name="avatar"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('avatar')}</FormLabel>
                      <FormControl >
                        <AvatarPicker className='ml-1' value={field.value || ''} onChange={field.onChange} />
                      </FormControl>
                      <FormDescription>{t('avatarDesc')}</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />


                {/* Document type (agents.type) */}
                <FormField
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('docType')}</FormLabel>
                      <FormControl>
                        <DocTypeSelect value={field.value || 'doc'} onChange={field.onChange} />
                      </FormControl>
                      <FormDescription>{t('docTypeDesc')}</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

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
                    name="version"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('version')}</FormLabel>
                        <FormControl>
                          <Input placeholder="1.0" {...field} />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('descLabel')}</FormLabel>
                      <FormControl>
                        <Input placeholder={t('descPlaceholder')} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="introduce"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('welcome')}</FormLabel>
                      <FormControl>
                        <Textarea rows={2} placeholder={t('welcomePlaceholder')} {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="instruction"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('instruction')}</FormLabel>
                      <FormControl>
                        <Textarea rows={6} placeholder={t('instructionPlaceholder')} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="tools"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('tools')}</FormLabel>
                      <FormControl>
                        <ToolPicker
                          type={form.watch('type') || 'doc'}
                          value={field.value || []}
                          onChange={field.onChange}
                        />
                      </FormControl>
                      <FormDescription>
                        {t('toolsDesc')}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {isNew && (
                  <div className="flex items-center justify-between rounded-md border p-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium">{t('publishOnCreate')}</p>
                      <p className="text-xs text-muted-foreground">{t('publishOnCreateDesc')}</p>
                    </div>
                    <Switch checked={publishOnCreate} onCheckedChange={setPublishOnCreate} />
                  </div>
                )}


                {selectedAgent && !isNew && (
                  <div className="grid gap-3 rounded-md border bg-muted/40 p-3 text-sm sm:grid-cols-3">
                    <div>
                      <p className="text-xs text-muted-foreground">{t('owner')}</p>
                      <p className="truncate">{selectedAgent.owner || '-'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">{t('source')}</p>
                      <p>{selectedAgent.isOfficial ? t('official') : t('userPublished')}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">{t('installCount')}</p>
                      <p>{selectedAgent.installCount ?? 0}</p>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  {selectedAgent && !isNew ? (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button type="button" variant="destructive" disabled={deleting}>
                          {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          <Trash2 className="mr-2 h-4 w-4" />
                          {t('common:delete')}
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

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedAgent && !isNew && agentStatus === 'approved' && (
                      <Button type="button" variant="outline" onClick={onUnpublish}>
                        <PackageOpen className="mr-2 h-4 w-4" />
                        {t('unpublish')}
                      </Button>
                    )}
                    {selectedAgent && !isNew && agentStatus === 'pending' && (
                      <Button type="button" variant="outline" onClick={() => openReview('reject')}>
                        <X className="mr-2 h-4 w-4" />
                        {t('reject')}
                      </Button>
                    )}
                    {selectedAgent && !isNew && agentStatus !== 'approved' && (
                      <Button
                        type="button"
                        onClick={() => openReview('approve')}
                        className="bg-green-600 hover:bg-green-700"
                      >
                        <Rocket className="mr-2 h-4 w-4" />
                        {t('approveAndPublish')}
                      </Button>
                    )}
                    {(isNew || selectedAgent) && (
                      <Button type="submit" disabled={saving}>
                        {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {t('common:save')}
                      </Button>
                    )}
                  </div>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      </main>


      {/* Review dialog */}
      <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reviewMode === 'approve' ? t('reviewApproveTitle') : t('reviewRejectTitle')}
            </DialogTitle>
            <DialogDescription>
              {reviewMode === 'approve' ? t('reviewApproveDesc') : t('reviewRejectDesc')}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>{t('reviewCommentLabel')}</Label>
            <Textarea
              rows={3}
              placeholder={reviewMode === 'approve' ? t('reviewApprovePlaceholder') : t('reviewRejectPlaceholder')}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReviewOpen(false)}>
              {t('common:cancel')}
            </Button>
            <Button
              type="button"
              onClick={onReview}
              disabled={reviewing}
              className={reviewMode === 'approve' ? 'bg-green-600 hover:bg-green-700' : ''}
            >
              {reviewing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {reviewMode === 'approve' ? (
                <>
                  <ShieldCheck className="mr-2 h-4 w-4" /> {t('approveConfirm')}
                </>
              ) : (
                <>
                  <ShieldX className="mr-2 h-4 w-4" /> {t('reject')}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

