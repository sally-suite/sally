import { useEffect, useState, useCallback, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  Plus, Search, Loader2, Trash2, Bot, X, Rocket,
  ShieldCheck, ShieldX, PackageOpen,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent } from '@/components/ui/card';
import {
  Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription,
} from '@/components/ui/form';
import { AvatarPicker } from '@/components/AvatarPicker';
import { ToolPicker } from '@/components/ToolPicker';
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

const agentSchema = z.object({
  avatar: z.string(),
  type: z.string().min(1, '请选择文档类型'),
  name: z
    .string()
    .min(2, '名称至少 2 个字符')
    .refine((v) => !/\s/.test(v), '名称不能包含空格'),
  description: z.string().min(2, '描述至少 2 个字符'),
  introduce: z.string().default(''),
  instruction: z.string().min(1, '请输入指令/系统提示'),
  version: z.string().default('1.0'),
  tools: z.array(z.string()).default([]),
});

type AgentFormValues = z.infer<typeof agentSchema>;

const STATUS_META: Record<AgentListingStatus, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  '': { label: '未上架', variant: 'outline' },
  pending: { label: '待审核', variant: 'secondary' },
  approved: { label: '已上架', variant: 'default' },
  rejected: { label: '已驳回', variant: 'destructive' },
  deprecated: { label: '已下架', variant: 'outline' },
};

/* 头像通过 AvatarPicker 组件选择（Emoji 或上传图片 base64） */

// 文档类型（对应 agents 表的 type 字段）
const DOC_TYPES = [
  { value: 'doc', label: '文档（doc）' },
  { value: 'sheet', label: '表格（sheet）' },
  { value: 'slide', label: '演示（slide）' },
  { value: 'email', label: '邮件（email）' },
  { value: 'note', label: '笔记（note）' },
  { value: 'side', label: '侧边栏（side）' },
];

const DEFAULT_FORM = { avatar: '🤖', type: 'doc', name: '', description: '', introduce: '', instruction: '', version: '1.0', tools: [] as string[] };

export default function Agents() {
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<AgentListingStatus>('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [publishOnCreate, setPublishOnCreate] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewMode, setReviewMode] = useState<'approve' | 'reject'>('approve');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewing, setReviewing] = useState(false);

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
      const res = await fetchAgents(keyword, statusFilter, sourceFilter, 0, 500);
      setAgents(res.list);
      setTotal(res.total);
      if (selectedId && !res.list.some((a) => a.id === selectedId)) {
        setSelectedId(null);
        setIsNew(false);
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
        toast.success('智能体已创建');
        setIsNew(false);
        setSelectedId(saved.id);
      } else {
        await updateAgent({ ...payload, id: selectedAgent.id });
        toast.success('智能体已更新');
      }
      await load();
    } catch (e: any) {
      toast.error(e.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!selectedAgent) return;
    setDeleting(true);
    try {
      await removeAgent(selectedAgent.id);
      toast.success('智能体已删除');
      setSelectedId(null);
      setIsNew(false);
      await load();
    } catch (e: any) {
      toast.error(e.message || '删除失败');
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
        toast.success('已审核通过并上架到市场');
      } else {
        await rejectAgent(selectedAgent.id, reviewComment.trim());
        toast.success('已驳回该智能体');
      }
      setReviewOpen(false);
      await load();
    } catch (e: any) {
      toast.error(e.message || '操作失败');
    } finally {
      setReviewing(false);
    }
  };

  const onUnpublish = async () => {
    if (!selectedAgent) return;
    try {
      await unpublishAgent(selectedAgent.id);
      toast.success('已从市场下架');
      await load();
    } catch (e: any) {
      toast.error(e.message || '下架失败');
    }
  };


  const agentStatus = (selectedAgent?.listingStatus as AgentListingStatus) || '';
  const statusMeta = STATUS_META[agentStatus];

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left: agent list */}
      <aside className="flex w-80 shrink-0 flex-col border-r bg-background">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold">智能体列表</h2>
            <p className="text-xs text-muted-foreground">共 {total} 个</p>
          </div>
          <Button size="sm" onClick={handleNew}>
            <Plus className="h-4 w-4" />
            新建
          </Button>
        </div>

        <div className="relative border-b p-3">
          <Search className="absolute left-5 top-5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="搜索名称 / 描述 / 所有者..."
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            className="pl-8"
          />
        </div>

        <div className="flex flex-wrap gap-1 border-b p-2">
          {(['', 'pending', 'approved', 'rejected', 'deprecated'] as AgentListingStatus[]).map((s) => (
            <button
              key={s || 'all'}
              onClick={() => setStatusFilter(s)}
              className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
                statusFilter === s ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'
              }`}
            >
              {STATUS_META[s].label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-auto">
          {loading && agents.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">加载中...</div>
          ) : agents.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center text-sm text-muted-foreground">
              <Bot className="mb-2 h-8 w-8 text-muted-foreground/60" />
              暂无智能体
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
                      {agent.isOfficial ? '官方' : agent.owner || '未知'}
                    </p>
                  </div>
                  <Badge variant={STATUS_META[st].variant} className="shrink-0">
                    {STATUS_META[st].label}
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
            {isNew ? '新建智能体' : selectedAgent ? `智能体 · ${selectedAgent.name}` : '智能体管理'}
          </h2>
          {selectedAgent && !isNew && (
            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
          )}
        </div>
        <p className="mb-4 text-sm text-muted-foreground">
          {isNew
            ? '创建由管理员拥有的智能体，可上架到智能体市场供用户安装。'
            : selectedAgent
              ? '查看并编辑智能体信息，或进行审核 / 上架 / 下架操作。'
              : '从左侧选择智能体，或点击“新建”创建智能体。'}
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
                      <FormLabel>头像</FormLabel>
                      <FormControl >
                        <AvatarPicker className='ml-1' value={field.value || ''} onChange={field.onChange} />
                      </FormControl>
                      <FormDescription>支持选择 Emoji 或上传图片（自动压缩为 base64 保存）。</FormDescription>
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
                      <FormLabel>文档类型 *</FormLabel>
                      <Select value={field.value || 'doc'} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="选择文档类型" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {DOC_TYPES.map((t) => (
                            <SelectItem key={t.value} value={t.value}>
                              {t.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormDescription>智能体所属的文档类型，对应数据表 type 字段。</FormDescription>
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
                        <FormLabel>名称 *</FormLabel>
                        <FormControl>
                          <Input placeholder="例如 doc-writer" {...field} />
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
                        <FormLabel>版本</FormLabel>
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
                      <FormLabel>描述 *</FormLabel>
                      <FormControl>
                        <Input placeholder="简要描述该智能体的用途" {...field} />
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
                      <FormLabel>欢迎语</FormLabel>
                      <FormControl>
                        <Textarea rows={2} placeholder="智能体向用户打招呼的话..." {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="instruction"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>指令 / 系统提示 *</FormLabel>
                      <FormControl>
                        <Textarea rows={6} placeholder="定义智能体的行为、职责与约束..." {...field} />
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
                      <FormLabel>工具</FormLabel>
                      <FormControl>
                        <ToolPicker
                          type={form.watch('type') || 'doc'}
                          value={field.value || []}
                          onChange={field.onChange}
                        />
                      </FormControl>
                      <FormDescription>
                        根据文档类型展示可用工具（含已停用状态），勾选后保存。通用工具始终可选。
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {isNew && (
                  <div className="flex items-center justify-between rounded-md border p-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium">创建后上架到市场</p>
                      <p className="text-xs text-muted-foreground">直接以官方身份上架，无需审核。</p>
                    </div>
                    <Switch checked={publishOnCreate} onCheckedChange={setPublishOnCreate} />
                  </div>
                )}


                {selectedAgent && !isNew && (
                  <div className="grid gap-3 rounded-md border bg-muted/40 p-3 text-sm sm:grid-cols-3">
                    <div>
                      <p className="text-xs text-muted-foreground">所有者</p>
                      <p className="truncate">{selectedAgent.owner || '-'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">来源</p>
                      <p>{selectedAgent.isOfficial ? '官方' : '用户发布'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">安装次数</p>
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
                          删除
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>确认删除该智能体？</AlertDialogTitle>
                          <AlertDialogDescription>删除后将从市场下架且无法恢复。</AlertDialogDescription>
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

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedAgent && !isNew && agentStatus === 'approved' && (
                      <Button type="button" variant="outline" onClick={onUnpublish}>
                        <PackageOpen className="mr-2 h-4 w-4" />
                        下架
                      </Button>
                    )}
                    {selectedAgent && !isNew && agentStatus === 'pending' && (
                      <Button type="button" variant="outline" onClick={() => openReview('reject')}>
                        <X className="mr-2 h-4 w-4" />
                        驳回
                      </Button>
                    )}
                    {selectedAgent && !isNew && agentStatus !== 'approved' && (
                      <Button
                        type="button"
                        onClick={() => openReview('approve')}
                        className="bg-green-600 hover:bg-green-700"
                      >
                        <Rocket className="mr-2 h-4 w-4" />
                        审核通过并上架
                      </Button>
                    )}
                    {(isNew || selectedAgent) && (
                      <Button type="submit" disabled={saving}>
                        {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        保存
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
              {reviewMode === 'approve' ? '审核通过并上架' : '驳回智能体'}
            </DialogTitle>
            <DialogDescription>
              {reviewMode === 'approve'
                ? '通过后将把该智能体上架到智能体市场，全局用户均可浏览与安装。'
                : '驳回后该智能体将保持未上架状态。'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>审核意见（可选）</Label>
            <Textarea
              rows={3}
              placeholder={reviewMode === 'approve' ? '可填写通过说明...' : '请填写驳回原因...'}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReviewOpen(false)}>
              取消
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
                  <ShieldCheck className="mr-2 h-4 w-4" /> 通过并上架
                </>
              ) : (
                <>
                  <ShieldX className="mr-2 h-4 w-4" /> 驳回
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

