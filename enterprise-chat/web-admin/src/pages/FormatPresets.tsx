import { useEffect, useState, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Plus, Search, Loader2, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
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
  fetchFormatPresets,
  saveFormatPreset,
  removeFormatPreset,
  uploadFormatTemplate,
} from '@/api/admin';
import type { FormatPresetRow } from '@/types';

const TEXT_ELEMENT_KEYS = ['title', 'H1', 'H2', 'H3', 'H4', 'paragraph'] as const;
// 元素 → i18n key 映射（label 通过 t() 解析）
const ELEMENT_KEY: Record<string, string> = {
  title: 'elTitle',
  H1: 'elH1',
  H2: 'elH2',
  H3: 'elH3',
  H4: 'elH4',
  paragraph: 'elParagraph',
  image: 'elImage',
  list: 'elList',
  table: 'elTable',
};

interface ElementState {
  fontSize: string;
  lineHeight: string;
  fontFamily: string;
  spacingBefore: string;
  spacingAfter: string;
  textIndent: string;
  color: string;
  fontWeight: string;
  textAlignment: string;
}

function emptyElement(): ElementState {
  return { fontSize: '', lineHeight: '', fontFamily: '', spacingBefore: '', spacingAfter: '', textIndent: '', color: '', fontWeight: '', textAlignment: '' };
}

function toElementState(el: any): ElementState {
  const s = emptyElement();
  if (!el || typeof el !== 'object') return s;
  const num = (v: any) => (v === undefined || v === null ? '' : String(v));
  return {
    fontSize: num(el.fontSize),
    lineHeight: num(el.lineHeight),
    fontFamily: el.fontFamily || '',
    spacingBefore: num(el.spacingBefore),
    spacingAfter: num(el.spacingAfter),
    textIndent: num(el.textIndent),
    color: el.color || '',
    fontWeight: el.fontWeight || '',
    textAlignment: el.textAlignment || '',
  };
}

function fromElementState(s: ElementState, keepOriginal: any): any {
  const el: any = { ...(keepOriginal || {}) };
  const setNum = (key: string, v: string) => {
    if (v === '') delete el[key];
    else {
      const n = parseFloat(v);
      if (!isNaN(n)) el[key] = n;
    }
  };
  setNum('fontSize', s.fontSize);
  setNum('lineHeight', s.lineHeight);
  setNum('spacingBefore', s.spacingBefore);
  setNum('spacingAfter', s.spacingAfter);
  setNum('textIndent', s.textIndent);
  if (s.fontFamily) el.fontFamily = s.fontFamily;
  else delete el.fontFamily;
  if (s.color) el.color = s.color;
  else delete el.color;
  if (s.fontWeight) el.fontWeight = s.fontWeight;
  else delete el.fontWeight;
  if (s.textAlignment) el.textAlignment = s.textAlignment;
  else delete el.textAlignment;
  return el;
}

export default function FormatPresets() {
  const { t } = useTranslation('formatPresets');
  const [presets, setPresets] = useState<FormatPresetRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploading, setUploading] = useState(false);

  // 表单状态
  const [presetId, setPresetId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [enabled, setEnabled] = useState(true);
  const [templateFile, setTemplateFile] = useState('');
  const [configText, setConfigText] = useState('');
  const [elementStates, setElementStates] = useState<Record<string, ElementState>>({});

  const selectedPreset = useMemo(
    () => presets.find((p) => p.id === selectedId) || null,
    [presets, selectedId]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchFormatPresets(keyword, 0, 200);
      setPresets(res.list);
      setTotal(res.total);
      if (selectedId && !res.list.some((p) => p.id === selectedId)) {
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

  const applyConfigText = (text: string) => {
    setConfigText(text);
    try {
      const cfg = JSON.parse(text);
      const elements = cfg.elements || cfg;
      const states: Record<string, ElementState> = {};
      for (const key of TEXT_ELEMENT_KEYS) {
        states[key] = toElementState(elements[key]);
      }
      setElementStates(states);
    } catch {
      // JSON 非法时保留文本由用户修正
    }
  };

  const resetForm = () => {
    setPresetId('');
    setName('');
    setDescription('');
    setSortOrder('0');
    setEnabled(true);
    setTemplateFile('');
    setConfigText('');
    setElementStates({});
  };

  useEffect(() => {
    if (isNew) {
      resetForm();
    } else if (selectedPreset) {
      setPresetId(selectedPreset.presetId);
      setName(selectedPreset.name);
      setDescription(selectedPreset.description || '');
      setSortOrder(String(selectedPreset.sortOrder ?? 0));
      setEnabled(selectedPreset.enabled);
      setTemplateFile(selectedPreset.templateFile || '');
      applyConfigText(selectedPreset.config || '{}');
    } else {
      resetForm();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, isNew]);

  const buildConfig = () => {
    let elements: any = {};
    if (configText.trim()) {
      try {
        const cfg = JSON.parse(configText);
        elements = cfg.elements || cfg;
      } catch {
        // configText 为空或非法时，以空 elements 为基础从表单状态构建
        elements = {};
      }
    }
    const result: any = { elements: { ...elements } };
    for (const key of TEXT_ELEMENT_KEYS) {
      result.elements[key] = fromElementState(elementStates[key] || emptyElement(), elements[key]);
    }
    return result;
  };

  const handleSelect = (p: FormatPresetRow) => {
    setSelectedId(p.id);
    setIsNew(false);
  };

  const handleNew = () => {
    setSelectedId(null);
    setIsNew(true);
  };

  const handleUpload = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadFormatTemplate(file);
      setTemplateFile(res.url);
      if (res.config) {
        applyConfigText(JSON.stringify({ elements: res.config }, null, 2));
        toast.success(t('uploadedParsed'));
      } else {
        toast.warning(t('uploadedNoParse'));
      }
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setUploading(false);
    }
  };

  const updateElementState = (key: string, field: keyof ElementState, value: string) => {
    setElementStates((prev) => ({
      ...prev,
      [key]: { ...(prev[key] || emptyElement()), [field]: value },
    }));
  };

  const syncConfigFromStates = () => {
    try {
      const cfg = buildConfig();
      setConfigText(JSON.stringify(cfg, null, 2));
    } catch (e: any) {
      console.error('Failed to sync config from states:', e);
      // 忽略
    }
  };

  const onSave = async () => {
    if (!presetId.trim()) return toast.error(t('presetIdRequired'));
    if (!name.trim()) return toast.error(t('nameRequired'));
    let config: any;
    try {
      config = buildConfig();
    } catch (e: any) {
      return toast.error(t('invalidJson', { msg: e?.message || 'parse error' }));
    }
    setSaving(true);
    try {
      await saveFormatPreset({
        presetId: presetId.trim(),
        name: name.trim(),
        description,
        config,
        templateFile: templateFile || null,
        enabled,
        sortOrder: Number(sortOrder) || 0,
      });
      toast.success(t('saved'));
      await load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!selectedPreset) return;
    setDeleting(true);
    try {
      await removeFormatPreset(selectedPreset.id);
      toast.success(t('deleted'));
      setSelectedId(null);
      await load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setDeleting(false);
    }
  };

  const editing = isNew || !!selectedPreset;

  return (
    <div className="flex h-full">
      {/* 左侧：模板列表 */}
      <main className="w-80 shrink-0 border-r p-4 space-y-3 overflow-y-auto">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder={t('searchPlaceholder')}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </div>
          <Button size="sm" onClick={handleNew}>
            <Plus className="h-4 w-4" />
          </Button>
        </div>

        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : presets.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {t('empty')}
          </p>
        ) : (
          <div className="space-y-2">
            {presets.map((p) => (
              <Card
                key={p.id}
                className={`cursor-pointer transition-colors ${
                  selectedId === p.id ? 'border-primary' : 'hover:border-muted-foreground/40'
                }`}
                onClick={() => handleSelect(p)}
              >
                <CardContent className="p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{p.name}</span>
                        {p.enabled ? (
                          <Badge variant="default" className="text-[10px]">{t('enabledBadge')}</Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[10px]">{t('disabledBadge')}</Badge>
                        )}
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {p.presetId} · {p.description || t('noDescription')}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
        <p className="text-xs text-muted-foreground">{t('totalCount', { count: total })}</p>
      </main>

      {/* 右侧：编辑面板 */}
      <main className="flex-1 overflow-y-auto p-6">
        {!editing ? (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <p>{t('selectHint')}</p>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6">
            <h2 className="text-lg font-semibold">
              {isNew ? t('titleNew') : t('titleEdit', { name: selectedPreset?.name })}
            </h2>

            {/* 基本信息 */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>{t('presetIdLabel')}</Label>
                <Input value={presetId} onChange={(e) => setPresetId(e.target.value)} placeholder={t('presetIdPlaceholder')} />
              </div>
              <div className="space-y-1.5">
                <Label>{t('nameLabel')}</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('namePlaceholder')} />
              </div>
              <div className="space-y-1.5 col-span-2">
                <Label>{t('descriptionLabel')}</Label>
                <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('descriptionPlaceholder')} />
              </div>
              <div className="space-y-1.5">
                <Label>{t('sortOrderLabel')}</Label>
                <Input type="number" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
              </div>
              <div className="flex items-center gap-2 pt-6">
                <Switch checked={enabled} onCheckedChange={setEnabled} id="enabled" />
                <Label htmlFor="enabled">{t('enabledToggleLabel')}</Label>
              </div>
            </div>

            {/* Word 模板上传 */}
            <div className="space-y-2 rounded-lg border p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">{t('wordTemplate')}</p>
                  <p className="text-xs text-muted-foreground">
                    {t('wordTemplateDesc')}
                  </p>
                </div>
                <label>
                  <input
                    type="file"
                    accept=".docx,.doc"
                    className="hidden"
                    onChange={(e) => handleUpload(e.target.files?.[0] || null)}
                  />
                  <Button size="sm" variant="outline" disabled={uploading} asChild>
                    <span className="cursor-pointer">
                      {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                      {uploading ? t('uploading') : t('uploadTemplate')}
                    </span>
                  </Button>
                </label>
              </div>
              {templateFile && (
                <p className="text-xs text-muted-foreground">
                  {t('currentTemplate')}
                  <a className="text-primary underline" href={templateFile} target="_blank" rel="noreferrer">
                    {templateFile}
                  </a>
                </p>
              )}
            </div>

            {/* 样式结构化编辑 */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">{t('styleConfigTitle')}</p>
                <p className="text-xs text-muted-foreground">{t('styleConfigHint')}</p>
              </div>
              {TEXT_ELEMENT_KEYS.map((key) => {
                const s = elementStates[key] || emptyElement();
                return (
                  <div key={key} className="rounded-lg border p-3">
                    <p className="mb-2 text-xs font-medium text-muted-foreground">{t(ELEMENT_KEY[key])}</p>
                    <div className="grid grid-cols-4 gap-2">
                      <Input className="h-8" placeholder={t('phFontSize')} value={s.fontSize} onChange={(e) => updateElementState(key, 'fontSize', e.target.value)} />
                      <Input className="h-8" placeholder={t('phFontFamily')} value={s.fontFamily} onChange={(e) => updateElementState(key, 'fontFamily', e.target.value)} />
                      <Input className="h-8" placeholder={t('phLineHeight')} value={s.lineHeight} onChange={(e) => updateElementState(key, 'lineHeight', e.target.value)} />
                      <Input className="h-8" placeholder={t('phColor')} value={s.color} onChange={(e) => updateElementState(key, 'color', e.target.value)} />
                      <Input className="h-8" placeholder={t('phSpacingBefore')} value={s.spacingBefore} onChange={(e) => updateElementState(key, 'spacingBefore', e.target.value)} />
                      <Input className="h-8" placeholder={t('phSpacingAfter')} value={s.spacingAfter} onChange={(e) => updateElementState(key, 'spacingAfter', e.target.value)} />
                      <Input className="h-8" placeholder={t('phIndent')} value={s.textIndent} onChange={(e) => updateElementState(key, 'textIndent', e.target.value)} />
                      <Input className="h-8" placeholder={t('phWeight')} value={s.fontWeight} onChange={(e) => updateElementState(key, 'fontWeight', e.target.value)} />
                    </div>
                  </div>
                );
              })}
              <Button type="button" size="sm" variant="outline" onClick={syncConfigFromStates}>
                {t('syncJson')}
              </Button>
            </div>

            {/* JSON 编辑 */}
            <div className="space-y-2">
              <p className="text-sm font-medium">{t('jsonTitle')}</p>
              <textarea
                className="flex min-h-[240px] w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={configText}
                onChange={(e) => setConfigText(e.target.value)}
                placeholder='{"elements": {"title": {...}, "H1": {...}, ...}}'
              />
            </div>

            {/* 操作 */}
            <div className="flex items-center justify-between pb-8">
              {selectedPreset && !isNew ? (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button type="button" variant="destructive" disabled={deleting}>
                      {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      <Trash2 className="mr-2 h-4 w-4" />
                      {t('deleteTemplate')}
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
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    if (selectedPreset && !isNew) {
                      setPresetId(selectedPreset.presetId);
                      setName(selectedPreset.name);
                      setDescription(selectedPreset.description || '');
                      setSortOrder(String(selectedPreset.sortOrder ?? 0));
                      setEnabled(selectedPreset.enabled);
                      setTemplateFile(selectedPreset.templateFile || '');
                      applyConfigText(selectedPreset.config || '{}');
                    } else {
                      resetForm();
                    }
                  }}
                >
                  {t('reset')}
                </Button>
                <Button type="button" onClick={onSave} disabled={saving}>
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {saving ? t('saving') : t('save')}
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

