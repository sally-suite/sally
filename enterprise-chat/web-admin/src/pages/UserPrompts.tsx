import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import { Plus, Search, Loader2, Trash2, Sparkles, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { fetchUserPrompts, saveUserPrompt, removeUserPrompt } from '@/api/admin';
import type { UserPromptRow, UserPromptPage } from '@/types';

const PAGE_LIMIT = 50;
const TYPE_OPTIONS = [
  { value: 'doc', label: '文档 (doc)' },
  { value: 'sheet', label: '表格 (sheet)' },
  { value: 'slide', label: '演示 (slide)' },
  { value: 'side', label: '侧边栏 (side)' },
];

function typeLabel(type?: string | null) {
  if (!type) return '通用';
  return TYPE_OPTIONS.find((t) => t.value === type)?.label || type;
}

interface FormState {
  id?: number;
  type: string;
  name: string;
  description: string;
  agent: string;
  prompt: string;
  email: string;
  order: string;
  isOfficial: boolean;
}

function emptyForm(): FormState {
  // 管理端新建默认为官方提示词
  return { type: '', name: '', description: '', agent: '', prompt: '', email: '', order: '0', isOfficial: true };
}

function toForm(row: UserPromptRow): FormState {
  return {
    id: row.id,
    type: row.type || '',
    name: row.name || '',
    description: row.description || '',
    agent: row.agent || '',
    prompt: row.prompt || '',
    email: row.email || '',
    order: String(row.order ?? 0),
    isOfficial: !!row.isOfficial,
  };
}

export default function UserPrompts() {
  const [data, setData] = useState<UserPromptPage>({ list: [], total: 0, facets: { types: [], agents: [] } });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // 过滤条件
  const [filterType, setFilterType] = useState('');
  const [filterAgent, setFilterAgent] = useState('');
  const [filterEmail, setFilterEmail] = useState('');
  const [filterSource, setFilterSource] = useState<'all' | 'official' | 'user'>('all');
  const [keyword, setKeyword] = useState('');
  const [offset, setOffset] = useState(0);

  // 表单
  const [form, setForm] = useState<FormState>(emptyForm());
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const load = useCallback(async (opts?: { keepSelection?: boolean }) => {
    setLoading(true);
    try {
      const res = await fetchUserPrompts({
        keyword: keyword.trim() || undefined,
        type: filterType || undefined,
        agent: filterAgent.trim() || undefined,
        email: filterEmail.trim() || undefined,
        isOfficial: filterSource === 'all' ? '' : filterSource === 'official',
        offset,
        limit: PAGE_LIMIT,
      });
      setData(res);
      if (!opts?.keepSelection || !res.list.some((r) => r.id === selectedId)) {
        setSelectedId(null);
        setForm(emptyForm());
      }
    } catch (err: any) {
      toast.error(err?.message || '加载提示词失败');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyword, filterType, filterAgent, filterEmail, filterSource, offset, selectedId]);

  // 过滤条件变化时重新加载
  useEffect(() => {
    const t = setTimeout(() => load(), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyword, filterType, filterAgent, filterEmail, filterSource, offset]);

  function selectRow(row: UserPromptRow) {
    setSelectedId(row.id);
    setForm(toForm(row));
  }

  async function onSave() {
    if (!form.name.trim()) {
      toast.error('请填写提示词名称');
      return;
    }
    if (!form.prompt.trim()) {
      toast.error('请填写提示词内容');
      return;
    }
    setSaving(true);
    try {
      await saveUserPrompt({
        id: form.id,
        type: form.type || null,
        name: form.name.trim(),
        description: form.description.trim(),
        agent: form.agent.trim() || null,
        prompt: form.prompt,
        email: form.email.trim() || null,
        order: Number(form.order) || 0,
        isOfficial: form.isOfficial,
      });
      toast.success(form.id ? '已更新' : '已创建');
      await load({ keepSelection: true });
    } catch (err: any) {
      toast.error(err?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  }

  async function onDelete() {
    if (!form.id) return;
    setDeleting(true);
    try {
      await removeUserPrompt(form.id);
      toast.success('已删除');
      setSelectedId(null);
      setForm(emptyForm());
      await load();
    } catch (err: any) {
      toast.error(err?.message || '删除失败');
    } finally {
      setDeleting(false);
    }
  }

  const selectedRow = data.list.find((r) => r.id === selectedId);
  const hasNext = offset + PAGE_LIMIT < data.total;
  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b px-6 py-4">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold">
            <Sparkles className="h-5 w-5" />
            快捷提示词管理
          </h1>
          <p className="text-sm text-muted-foreground">
            管理员创建的提示词对所有用户可见；也可以查看和修改用户自己创建的提示词。
          </p>
        </div>
        <Button
          onClick={() => {
            setSelectedId(null);
            setForm(emptyForm());
          }}
        >
          <Plus className="mr-2 h-4 w-4" />
          新建提示词
        </Button>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* 左侧：过滤 + 列表 */}
        <aside className="flex w-[400px] shrink-0 flex-col border-r">
          <div className="space-y-2 border-b p-4">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="搜索名称 / 描述 / 内容"
                value={keyword}
                onChange={(e) => {
                  setOffset(0);
                  setKeyword(e.target.value);
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Select
                value={filterType || 'all'}
                onValueChange={(v) => {
                  setOffset(0);
                  setFilterType(v === 'all' ? '' : v);
                }}
              >
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="类型" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部类型</SelectItem>
                  {Array.from(new Set([...TYPE_OPTIONS.map((t) => t.value), ...data.facets.types])).map((t) => (
                    <SelectItem key={t} value={t}>
                      {typeLabel(t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={filterSource}
                onValueChange={(v) => {
                  setOffset(0);
                  setFilterSource(v as 'all' | 'official' | 'user');
                }}
              >
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="来源" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部来源</SelectItem>
                  <SelectItem value="official">官方（管理员）</SelectItem>
                  <SelectItem value="user">用户创建</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input
                className="h-9"
                placeholder="Agent 过滤"
                value={filterAgent}
                onChange={(e) => {
                  setOffset(0);
                  setFilterAgent(e.target.value);
                }}
              />
              <Input
                className="h-9"
                placeholder="用户 Email 过滤"
                value={filterEmail}
                onChange={(e) => {
                  setOffset(0);
                  setFilterEmail(e.target.value);
                }}
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-3">
            {loading && data.list.length === 0 ? (
              <div className="flex h-32 items-center justify-center text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> 加载中...
              </div>
            ) : data.list.length === 0 ? (
              <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">暂无提示词</div>
            ) : (
              <div className="space-y-2">
                {data.list.map((row) => (
                  <Card
                    key={row.id}
                    className={`cursor-pointer transition-colors hover:bg-accent/50 ${
                      selectedId === row.id ? 'border-primary bg-accent/50' : ''
                    }`}
                    onClick={() => selectRow(row)}
                  >
                    <CardContent className="p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">{row.name}</span>
                        {row.isOfficial ? (
                          <Badge>官方</Badge>
                        ) : (
                          <Badge variant="secondary">用户</Badge>
                        )}
                      </div>
                      {row.description && (
                        <p className="mt-1 truncate text-xs text-muted-foreground">{row.description}</p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline">{typeLabel(row.type)}</Badge>
                        {row.agent && <Badge variant="outline">{row.agent}</Badge>}
                        {row.email && <span className="truncate text-xs text-muted-foreground">{row.email}</span>}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t px-4 py-2 text-sm text-muted-foreground">
            <span>
              共 {data.total} 条
              {data.total > 0 ? `（第 ${offset + 1}-${Math.min(offset + PAGE_LIMIT, data.total)} 条）` : ''}
            </span>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                disabled={offset === 0 || loading}
                onClick={() => setOffset(Math.max(0, offset - PAGE_LIMIT))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                disabled={!hasNext || loading}
                onClick={() => setOffset(offset + PAGE_LIMIT)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

        </aside>
        {/* 右侧：编辑表单 */}
        <main className="flex-1 overflow-y-auto p-6">
          <div className="mx-auto max-w-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-medium">{form.id ? `编辑提示词 #${form.id}` : '新建提示词'}</h2>
              {selectedRow && !selectedRow.isOfficial && (
                <span className="text-xs text-muted-foreground">
                  该提示词由用户 {selectedRow.email || '未知'} 创建
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>名称 *</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="提示词名称" />
              </div>
              <div className="space-y-1.5">
                <Label>类型</Label>
                <Select value={form.type || 'none'} onValueChange={(v) => setForm({ ...form, type: v === 'none' ? '' : v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="选择类型" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">通用（不限）</SelectItem>
                    {TYPE_OPTIONS.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>关联智能体（Agent）</Label>
                <Input
                  value={form.agent}
                  onChange={(e) => setForm({ ...form, agent: e.target.value })}
                  placeholder="留空表示不绑定智能体"
                  list="agent-suggestions"
                />
                <datalist id="agent-suggestions">
                  {data.facets.agents.map((a) => (
                    <option key={a} value={a} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1.5">
                <Label>排序 (order)</Label>
                <Input type="number" value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>描述</Label>
              <Input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="提示词用途说明（可选）"
              />
            </div>

            <div className="flex items-center justify-between rounded-md border p-3">
              <div className="space-y-0.5">
                <Label>官方提示词</Label>
                <p className="text-xs text-muted-foreground">
                  {form.isOfficial
                    ? '开启后该提示词将对所有用户可见（展示在 C 端快捷提示词列表中）。'
                    : '关闭后该提示词仅归属用户可见，不会展示给其他用户。'}
                </p>
              </div>
              <Switch
                checked={form.isOfficial}
                onCheckedChange={(checked) => setForm({ ...form, isOfficial: checked })}
              />
            </div>

            <div className="space-y-1.5">
              <Label>归属用户 Email</Label>
              <Input
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="留空则为官方提示词（对所有用户可见）"
                disabled={!!form.id}
              />
              <p className="text-xs text-muted-foreground">
                指定 email 则表示该提示词归属于此用户；留空时通常配合「官方提示词」开关使用。
              </p>
            </div>

            <div className="space-y-1.5">
              <Label>提示词内容 *</Label>
              <Textarea
                className="min-h-[200px] font-mono text-sm"
                value={form.prompt}
                onChange={(e) => setForm({ ...form, prompt: e.target.value })}
                placeholder="请输入提示词内容..."
              />
            </div>

            <div className="flex items-center justify-between pb-8">
              {form.id ? (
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
                      <AlertDialogTitle>确认删除该提示词？</AlertDialogTitle>
                      <AlertDialogDescription>该操作不可撤销，对应用户将不再看到该提示词。</AlertDialogDescription>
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
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    if (selectedRow) setForm(toForm(selectedRow));
                    else setForm(emptyForm());
                  }}
                >
                  重置
                </Button>
                <Button type="button" onClick={onSave} disabled={saving}>
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {saving ? '保存中...' : '保存'}
                </Button>
              </div>
            </div>
          </div>
        </main>

      </div>
    </div>
  );
}
