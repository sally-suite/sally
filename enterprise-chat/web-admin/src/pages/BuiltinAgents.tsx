import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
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
import type { BuiltinAgentCatalogItem } from '@/types';

interface FormState {
  id?: number;
  name: string;
  avatar: string;
  description: string;
  introduce: string;
  instruction: string;
  toolsText: string;
}

const EMPTY_FORM: FormState = {
  id: undefined,
  name: '',
  avatar: '🤖',
  description: '',
  introduce: '',
  instruction: '',
  toolsText: '',
};

const DOC_TYPES: { value: string; label: string }[] = [
  { value: 'doc', label: 'Word 文档' },
  { value: 'sheet', label: 'Excel 表格' },
  { value: 'slide', label: 'PPT 演示' },
  // { value: 'side', label: '侧边栏' },
  { value: 'email', label: 'Outlook 邮件' },
  // { value: 'note', label: '笔记' },
];

export default function BuiltinAgents() {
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
      toast.error(e.message || '加载失败');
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
      toolsText: ov?.tools?.length
        ? ov.tools.join(', ')
        : (item.defaultTools?.length ? item.defaultTools.join(', ') : item.tools.join(', ')),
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
      toolsText: (item.defaultTools?.length ? item.defaultTools : item.tools).join(', '),
    });
  };

  const onSave = async () => {
    if (!item) return;
    setSaving(true);
    try {
      const tools = form.toolsText
        .split(/[,，\n]/)
        .map((s) => s.trim())
        .filter(Boolean);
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
      toast.success('已保存内置智能体覆盖配置');
      await load();
    } catch (e: any) {
      toast.error(e.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const onReset = async () => {
    if (!item || !item.override?.id) return;
    setSaving(true);
    try {
      await removeBuiltinAgent(item.override.id);
      toast.success('已恢复为内置默认');
      await load();
    } catch (e: any) {
      toast.error(e.message || '重置失败');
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
              <SelectValue placeholder="选择文档类型" />
            </SelectTrigger>
            <SelectContent>
              {DOC_TYPES.map((d) => (
                <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex-1 overflow-auto">
          {loading && items.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">加载中...</div>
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
                    <ShieldCheck className="mr-1 h-3 w-3" /> 已覆盖
                  </Badge>
                ) : (
                  <Badge variant="outline" className="shrink-0">默认</Badge>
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
            {item ? `内置智能体 · ${item.override?.name || item.name}` : '内置智能体定制'}
          </h2>
          {item?.override && <Badge variant="default">已覆盖</Badge>}
        </div>
        <p className="mb-4 text-sm text-muted-foreground">
          仅覆盖以下数据字段（名称 / 图标 / 描述 / 介绍 / 指令 / 工具）。留空字段将继续使用内置默认值；保存后对企业内所有用户全局生效，不影响线上（C 端）版本。
        </p>

        {!item ? (
          <div className="text-sm text-muted-foreground">请在左侧选择一个内置智能体。</div>
        ) : (
          <Card className="max-w-3xl">
            <CardContent className="space-y-4 pt-6">
              <div className="space-y-1.5">
                <Label>名称</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="内置默认名称" />
              </div>
              <div className="space-y-1.5">
                <Label>图标</Label>
                <AvatarPicker className='ml-2' value={form.avatar} onChange={(v) => setForm({ ...form, avatar: v })} />
              </div>
              <div className="space-y-1.5">
                <Label>描述</Label>
                <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="智能体描述" />
              </div>

              <div className="space-y-1.5">
                <Label>介绍（欢迎语）</Label>
                <Textarea value={form.introduce} onChange={(e) => setForm({ ...form, introduce: e.target.value })} placeholder="智能体欢迎语（可选）" />
              </div>

              <div className="space-y-1.5">
                <Label>指令（Instruction / System Prompt）</Label>
                <Textarea
                  rows={12}
                  value={form.instruction}
                  onChange={(e) => setForm({ ...form, instruction: e.target.value })}
                  placeholder="留空则使用内置默认指令（打包在客户端内）。填入后将以该内容覆盖默认指令。"
                />
              </div>

              <div className="space-y-1.5">
                <Label>工具（逗号分隔）</Label>
                <Textarea value={form.toolsText} onChange={(e) => setForm({ ...form, toolsText: e.target.value })} placeholder="get_document_map, read_document, search" />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Button type="button" variant="outline" onClick={loadDefaults}>
                  <RotateCcw className="mr-2 h-4 w-4" /> 加载默认
                </Button>
                {overridden && (
                  <Button type="button" variant="destructive" onClick={onReset} disabled={saving}>
                    <Trash2 className="mr-2 h-4 w-4" /> 重置为默认
                  </Button>
                )}
                <Button type="button" onClick={onSave} disabled={saving} className="ml-auto">
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  <Save className="mr-2 h-4 w-4" /> 保存
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
};

