import { useEffect, useState, useCallback, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Plus, Search, Loader2, Trash2, Sparkles } from 'lucide-react';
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
import { fetchSkills, addSkill, removeSkill } from '@/api/admin';
import type { SkillRow } from '@/types';

const skillSchema = z.object({
  name: z.string().min(1, '请输入技能名称'),
  type: z.string().optional(),
  displayName: z.string().optional(),
  description: z.string().optional(),
  instruction: z.string().optional(),
});

type SkillFormValues = z.infer<typeof skillSchema>;

export default function Skills() {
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

  const listTitle = (skill: SkillRow) => skill.displayName || skill.name;

  return (
    <div className="flex h-full overflow-hidden">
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
                        <FormLabel>类型</FormLabel>
                        <FormControl>
                          <Input placeholder="doc / sheet / slide / general" {...field} />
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
  );
}

