import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2, RefreshCw, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  fetchImageModels,
  addImageModel,
  removeImageModel,
  setDefaultImageGenerate,
  setDefaultImageEdit,
} from '@/api/admin';
import PageHeader from '@/components/PageHeader';

export interface ImageModelRecord {
  id: number;
  model: string;
  provider?: string;
  adapter?: string;
  capabilities?: string[];
  isDefaultGenerate?: boolean;
  isDefaultEdit?: boolean;
  baseUrl?: string;
  apiKey?: string;
}

const ADAPTERS = [
  { id: 'openai-generations', label: 'OpenAI generations' },
  { id: 'openai-edits', label: 'OpenAI edits' },
  { id: 'openai-unified', label: 'OpenAI unified' },
];

export default function ImageModels() {
  const { t } = useTranslation('imageModels');
  const [list, setList] = useState<ImageModelRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    id: undefined as number | undefined,
    model: '',
    provider: '',
    adapter: 'openai-generations',
    baseUrl: '',
    apiKey: '',
    capabilityGenerate: true,
    capabilityEdit: false,
  });

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const data = await fetchImageModels();
      setList(data?.list || []);
    } catch (e: any) {
      toast.error(e?.message || 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!form.model.trim()) {
      toast.error(t('modelRequired'));
      return;
    }
    try {
      await addImageModel({
        id: form.id,
        model: form.model.trim(),
        provider: form.provider.trim() || undefined,
        adapter: form.adapter,
        baseUrl: form.baseUrl.trim() || undefined,
        apiKey: form.apiKey.trim() || undefined,
        capabilityGenerate: form.capabilityGenerate,
        capabilityEdit: form.capabilityEdit,
      });
      toast.success(t('saved'));
      setOpen(false);
      await load();
    } catch (e: any) {
      toast.error(e?.message || 'Save failed');
    }
  };

  const capLabel = (caps?: string[]) => {
    const hasG = caps?.includes('generate');
    const hasE = caps?.includes('edit');
    if (hasG && hasE) return t('capBoth');
    if (hasE) return t('capEdit');
    if (hasG) return t('capGenerate');
    return '—';
  };

  return (
    <div className="p-6 space-y-4">
      <PageHeader
        title={t('title')}
        description={t('description')}
        extra={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
              <RefreshCw className="h-4 w-4 mr-1" />
              {t('refresh')}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setForm({
                  id: undefined,
                  model: '',
                  provider: '',
                  adapter: 'openai-generations',
                  baseUrl: '',
                  apiKey: '',
                  capabilityGenerate: true,
                  capabilityEdit: false,
                });
                setOpen(true);
              }}
            >
              <Plus className="h-4 w-4 mr-1" />
              {t('add')}
            </Button>
          </div>
        }
      />

      <div className="rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="text-left p-3">{t('model')}</th>
              <th className="text-left p-3">{t('provider')}</th>
              <th className="text-left p-3">{t('adapter')}</th>
              <th className="text-left p-3">{t('capabilities')}</th>
              <th className="text-left p-3">{t('defaults')}</th>
              <th className="text-right p-3">{t('actions')}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((row) => (
              <tr key={row.id} className="border-t">
                <td className="p-3 font-medium">{row.model}</td>
                <td className="p-3 text-muted-foreground">{row.provider || '—'}</td>
                <td className="p-3 text-muted-foreground">{row.adapter || '—'}</td>
                <td className="p-3">
                  <Badge variant="secondary">{capLabel(row.capabilities)}</Badge>
                </td>
                <td className="p-3 space-x-1">
                  {row.isDefaultGenerate && (
                    <Badge>{t('defaultGenerate')}</Badge>
                  )}
                  {row.isDefaultEdit && <Badge variant="outline">{t('defaultEdit')}</Badge>}
                </td>
                <td className="p-3 text-right space-x-1">
                  {row.capabilities?.includes('generate') && !row.isDefaultGenerate && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        await setDefaultImageGenerate(row.id);
                        toast.success(t('setDefaultGenerate'));
                        await load();
                      }}
                    >
                      <Star className="h-3 w-3 mr-1" />
                      {t('defaultGenerate')}
                    </Button>
                  )}
                  {row.capabilities?.includes('edit') && !row.isDefaultEdit && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        await setDefaultImageEdit(row.id);
                        toast.success(t('setDefaultEdit'));
                        await load();
                      }}
                    >
                      {t('defaultEdit')}
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setForm({
                        id: row.id,
                        model: row.model,
                        provider: row.provider || '',
                        adapter: row.adapter || 'openai-generations',
                        baseUrl: row.baseUrl || '',
                        apiKey: row.apiKey || '',
                        capabilityGenerate: row.capabilities?.includes('generate') ?? true,
                        capabilityEdit: row.capabilities?.includes('edit') ?? false,
                      });
                      setOpen(true);
                    }}
                  >
                    {t('edit')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={async () => {
                      await removeImageModel({ id: row.id, model: row.model, provider: row.provider });
                      toast.success(t('removed'));
                      await load();
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </td>
              </tr>
            ))}
            {!loading && list.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-muted-foreground">
                  {t('empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form.id ? t('editModel') : t('addModel')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label>{t('model')}</Label>
              <Input
                value={form.model}
                onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))}
                placeholder="dall-e-3"
              />
            </div>
            <div>
              <Label>{t('provider')}</Label>
              <Input
                value={form.provider}
                onChange={(e) => setForm((f) => ({ ...f, provider: e.target.value }))}
              />
            </div>
            <div>
              <Label>{t('adapter')}</Label>
              <select
                className="w-full border rounded-md h-9 px-2 text-sm"
                value={form.adapter}
                onChange={(e) => setForm((f) => ({ ...f, adapter: e.target.value }))}
              >
                {ADAPTERS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-between">
              <Label>{t('capGenerate')}</Label>
              <Switch
                checked={form.capabilityGenerate}
                onCheckedChange={(v) => setForm((f) => ({ ...f, capabilityGenerate: v }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label>{t('capEdit')}</Label>
              <Switch
                checked={form.capabilityEdit}
                onCheckedChange={(v) => setForm((f) => ({ ...f, capabilityEdit: v }))}
              />
            </div>
            <div>
              <Label>Base URL</Label>
              <Input
                value={form.baseUrl}
                onChange={(e) => setForm((f) => ({ ...f, baseUrl: e.target.value }))}
              />
            </div>
            <div>
              <Label>API Key</Label>
              <Input
                type="password"
                value={form.apiKey}
                onChange={(e) => setForm((f) => ({ ...f, apiKey: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t('cancel')}
            </Button>
            <Button onClick={() => void save()}>{t('save')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}