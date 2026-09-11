import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Bot, Loader2, RotateCcw, Save, Trash2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import {
  fetchBuiltinCatalog, saveBuiltinAgent, removeBuiltinAgent,
} from '@/api/admin';
import { AvatarPicker } from '@/components/AvatarPicker';
import { ToolPicker } from '@/components/ToolPicker';
import type { BuiltinAgentCatalogItem } from '@/types';

interface FormState {
  id?: number;
  name: string;
  avatar: string;
  description: string;
  introduce: string;
  instruction: string;
  tools: string[];
}

const EMPTY_FORM: FormState = {
  id: undefined,
  name: '',
  avatar: '🤖',
  description: '',
  introduce: '',
  instruction: '',
  tools: [],
};

// 文档类型 → i18n key 映射（label 通过 t() 解析）
const DOC_TYPE_KEYS: { value: string; labelKey: string }[] = [
  { value: 'doc', labelKey: 'docWord' },
  { value: 'sheet', labelKey: 'docExcel' },
  { value: 'slide', labelKey: 'docPpt' },
  // { value: 'side', labelKey: 'docSide' },
  { value: 'email', labelKey: 'docEmail' },
  // { value: 'note', labelKey: 'docNote' },
];

export default function BuiltinAgents() {
  const { t } = useTranslation('builtinAgents');
  const [docType, setDocType] = useState<string>('doc');
  const [items, setItems] = useState<BuiltinAgentCatalogItem[]>([]);
  const [selectedAction, setSelectedAction] = useState<string>('');
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchBuiltinCatalog(docType);
      setItems(res.list);
      // Always reset selection to the first agent of the selected type.
      setSelectedAction(res.list[0]?.action || '');
    } catch (e: any) {
      toast.error(e.message || t('loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [docType]);

  useEffect(() => {
    load();
  }, [load]);

  // Pre-fill the form when the selected built-in agent changes.
  useEffect(() => {
    const item = items.find((i) => i.action === selectedAction);
    if (!item) {
      setForm(EMPTY_FORM);
      return;
    }
    const ov = item.override;
    // 默认值来自服务端从客户端插件提取的 instruction/introduce/tools，
    // 无覆盖时表单直接预填内置默认，管理员可在其基础上修改。
    setForm({
      id: ov?.id ?? undefined,
      name: ov?.name ?? item.name,
      avatar: ov?.avatar ?? '🤖',
      description: ov?.description ?? item.description,
      introduce: ov?.introduce ?? item.defaultIntroduce ?? '',
      instruction: ov?.instruction ?? item.defaultInstruction ?? '',
      tools: ov?.tools?.length
        ? ov.tools
        : (item.defaultTools?.length ? item.defaultTools : item.tools),
    });

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAction, items]);

  const item = items.find((i) => i.action === selectedAction);
  const overridden = !!item?.override;

  const loadDefaults = () => {
    if (!item) return;
    setForm({
      id: item.override?.id ?? undefined,
      name: item.name,
      avatar: '🤖',
      description: item.description,
      introduce: item.defaultIntroduce ?? '',
      instruction: item.defaultInstruction ?? '',
      tools: (item.defaultTools?.length ? item.defaultTools : item.tools),
    });
  };

  const onSave = async () => {
    if (!item) return;
    setSaving(true);
    try {
      const tools = form.tools;
      await saveBuiltinAgent({
        id: form.id,
        type: item.type,
        action: item.action,
        name: form.name,
        avatar: form.avatar || '🤖',
        description: form.description,
        introduce: form.introduce,
        instruction: form.instruction,
        tools,
      });
      toast.success(t('saved'));
      await load();
    } catch (e: any) {
      toast.error(e.message || t('saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const onReset = async () => {
    if (!item || !item.override?.id) return;
    setSaving(true);
    try {
      await removeBuiltinAgent(item.override.id);
      toast.success(t('restored'));
      await load();
    } catch (e: any) {
      toast.error(e.message || t('resetFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full">
      {/* Left: built-in agent list */}
      <aside className="w-64 shrink-0 border-r">
        <div className="border-b px-4 py-3">
          <Select value={docType} onValueChange={(v) => setDocType(v)}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder={t('docTypePh')} />
            </SelectTrigger>
            <SelectContent>
              {DOC_TYPE_KEYS.map((d) => (
                <SelectItem key={d.value} value={d.value}>{t(d.labelKey)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex-1 overflow-auto">
          {loading && items.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">{t('loading')}</div>
          ) : (
            items.map((it) => (
              <button
                key={it.action}
                onClick={() => setSelectedAction(it.action)}
                className={`flex w-full items-center gap-3 border-b px-4 py-3 text-left transition-colors hover:bg-accent ${selectedAction === it.action ? 'bg-accent' : ''
                  }`}
              >
                <Bot className="h-5 w-5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{it.override?.name || it.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{it.action}</p>
                </div>
                {it.override ? (
                  <Badge variant="default" className="shrink-0">
                    <ShieldCheck className="mr-1 h-3 w-3" /> {t('overridden')}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="shrink-0">{t('defaultLabel')}</Badge>
                )}
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Right: edit form */}
      <main className="flex-1 overflow-auto p-6">
        <div className="mb-1 flex items-center gap-3">
          <h2 className="text-xl font-semibold tracking-tight">
            {item ? t('titleName', { name: item.override?.name || item.name }) : t('titlePlain')}
          </h2>
          {item?.override && <Badge variant="default">{t('overridden')}</Badge>}
        </div>
        <p className="mb-4 text-sm text-muted-foreground">
          {t('desc')}
        </p>

        {!item ? (
          <div className="text-sm text-muted-foreground">{t('pickPrompt')}</div>
        ) : (
          <Card className="max-w-3xl">
            <CardContent className="space-y-4 pt-6">
              <div className="space-y-1.5">
                <Label>{t('nameLabel')}</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('namePh')} />
              </div>
              <div className="space-y-1.5">
                <Label>{t('avatarLabel')}</Label>
                <AvatarPicker className='ml-2' value={form.avatar} onChange={(v) => setForm({ ...form, avatar: v })} />
              </div>
              <div className="space-y-1.5">
                <Label>{t('descLabel')}</Label>
                <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder={t('descPh')} />
              </div>

              <div className="space-y-1.5">
                <Label>{t('introduceLabel')}</Label>
                <Textarea value={form.introduce} onChange={(e) => setForm({ ...form, introduce: e.target.value })} placeholder={t('introducePh')} />
              </div>

              <div className="space-y-1.5">
                <Label>{t('instructionLabel')}</Label>
                <Textarea
                  rows={12}
                  value={form.instruction}
                  onChange={(e) => setForm({ ...form, instruction: e.target.value })}
                  placeholder={t('instructionPh')}
                />
              </div>

              <div className="space-y-1.5">
                <Label>{t('toolsLabel')}</Label>
                <ToolPicker
                  type={docType}
                  value={form.tools}
                  onChange={(tools) => setForm({ ...form, tools })}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Button type="button" variant="outline" onClick={loadDefaults}>
                  <RotateCcw className="mr-2 h-4 w-4" /> {t('loadDefaults')}
                </Button>
                {overridden && (
                  <Button type="button" variant="destructive" onClick={onReset} disabled={saving}>
                    <Trash2 className="mr-2 h-4 w-4" /> {t('resetToDefault')}
                  </Button>
                )}
                <Button type="button" onClick={onSave} disabled={saving} className="ml-auto">
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  <Save className="mr-2 h-4 w-4" /> {t('save')}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
};

