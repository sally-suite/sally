import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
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
// 类型 → i18n key 映射（label 通过 t() 解析）
const TYPE_KEY: Record<string, string> = {
  doc: 'typeDoc',
  sheet: 'typeSheet',
  slide: 'typeSlide',
  side: 'typeSide',
};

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
  const { t } = useTranslation('userPrompts');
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
      toast.error(err?.message || t('loadFailed'));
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
      toast.error(t('nameRequired'));
      return;
    }
    if (!form.prompt.trim()) {
      toast.error(t('promptRequired'));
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
      toast.success(form.id ? t('updated') : t('created'));
      await load({ keepSelection: true });
    } catch (err: any) {
      toast.error(err?.message || t('saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  async function onDelete() {
    if (!form.id) return;
    setDeleting(true);
    try {
      await removeUserPrompt(form.id);
      toast.success(t('deleted'));
      setSelectedId(null);
      setForm(emptyForm());
      await load();
    } catch (err: any) {
      toast.error(err?.message || t('deleteFailed'));
    } finally {
      setDeleting(false);
    }
  }

  const selectedRow = data.list.find((r) => r.id === selectedId);
  const hasNext = offset + PAGE_LIMIT < data.total;
  const typeLabel = (type?: string | null) => {
    if (!type) return t('typeGeneric');
    return t(TYPE_KEY[type] || type);
  };
  const TYPE_OPTIONS = ['doc', 'sheet', 'slide', 'side'];
  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b px-6 py-4">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold">
            <Sparkles className="h-5 w-5" />
            {t('title')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('desc')}
          </p>
        </div>
        <Button
          onClick={() => {
            setSelectedId(null);
            setForm(emptyForm());
          }}
        >
          <Plus className="mr-2 h-4 w-4" />
          {t('newPrompt')}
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
                placeholder={t('searchPlaceholder')}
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
                  <SelectValue placeholder={t('typeLabel')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('allTypes')}</SelectItem>
                  {Array.from(new Set([...TYPE_OPTIONS, ...data.facets.types])).map((tp) => (
                    <SelectItem key={tp} value={tp}>
                      {typeLabel(tp)}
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
                  <SelectValue placeholder={t('sourceLabel')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('allSources')}</SelectItem>
                  <SelectItem value="official">{t('sourceOfficial')}</SelectItem>
                  <SelectItem value="user">{t('sourceUser')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input
                className="h-9"
                placeholder={t('agentFilter')}
                value={filterAgent}
                onChange={(e) => {
                  setOffset(0);
                  setFilterAgent(e.target.value);
                }}
              />
              <Input
                className="h-9"
                placeholder={t('emailFilter')}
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
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t('loading')}
              </div>
            ) : data.list.length === 0 ? (
              <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">{t('empty')}</div>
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
                          <Badge>{t('badgeOfficial')}</Badge>
                        ) : (
                          <Badge variant="secondary">{t('badgeUser')}</Badge>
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
              {t('totalCount', { count: data.total })}
              {data.total > 0 ? t('range', { from: offset + 1, to: Math.min(offset + PAGE_LIMIT, data.total) }) : ''}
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
              <h2 className="text-base font-medium">{form.id ? t('editTitle', { id: form.id }) : t('newTitle')}</h2>
              {selectedRow && !selectedRow.isOfficial && (
                <span className="text-xs text-muted-foreground">
                  {t('createdByUser', { email: selectedRow.email || t('unknown') })}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>{t('nameLabel')}</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('namePlaceholder')} />
              </div>
              <div className="space-y-1.5">
                <Label>{t('typeLabel')}</Label>
                <Select value={form.type || 'none'} onValueChange={(v) => setForm({ ...form, type: v === 'none' ? '' : v })}>
                  <SelectTrigger>
                    <SelectValue placeholder={t('selectType')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t('typeAny')}</SelectItem>
                    {TYPE_OPTIONS.map((tp) => (
                      <SelectItem key={tp} value={tp}>
                        {typeLabel(tp)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>{t('agentLabel')}</Label>
                <Input
                  value={form.agent}
                  onChange={(e) => setForm({ ...form, agent: e.target.value })}
                  placeholder={t('agentPlaceholder')}
                  list="agent-suggestions"
                />
                <datalist id="agent-suggestions">
                  {data.facets.agents.map((a) => (
                    <option key={a} value={a} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1.5">
                <Label>{t('orderLabel')}</Label>
                <Input type="number" value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>{t('descLabel')}</Label>
              <Input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder={t('descPlaceholder')}
              />
            </div>

            <div className="flex items-center justify-between rounded-md border p-3">
              <div className="space-y-0.5">
                <Label>{t('officialLabel')}</Label>
                <p className="text-xs text-muted-foreground">
                  {form.isOfficial
                    ? t('officialOn')
                    : t('officialOff')}
                </p>
              </div>
              <Switch
                checked={form.isOfficial}
                onCheckedChange={(checked) => setForm({ ...form, isOfficial: checked })}
              />
            </div>

            <div className="space-y-1.5">
              <Label>{t('emailLabel')}</Label>
              <Input
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder={t('emailPlaceholder')}
                disabled={!!form.id}
              />
              <p className="text-xs text-muted-foreground">
                {t('emailHint')}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label>{t('promptLabel')}</Label>
              <Textarea
                className="min-h-[200px] font-mono text-sm"
                value={form.prompt}
                onChange={(e) => setForm({ ...form, prompt: e.target.value })}
                placeholder={t('promptPlaceholder')}
              />
            </div>

            <div className="flex items-center justify-between pb-8">
              {form.id ? (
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

              <div className="flex gap-2">
                {/* <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    if (selectedRow) setForm(toForm(selectedRow));
                    else setForm(emptyForm());
                  }}
                >
                  {t('reset')}
                </Button> */}
                <Button type="button" onClick={onSave} disabled={saving}>
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {saving ? t('saving') : t('save')}
                </Button>
              </div>
            </div>
          </div>
        </main>

      </div>
    </div>
  );
}
