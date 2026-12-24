import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { ArrowUp, FolderOpen, Loader2, Plus, Save, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import PageHeader from '@/components/PageHeader';
import { browseDirs, fetchAgentSettings, saveAgentSettings } from '@/api/admin';
import type { AgentSettings as AgentSettingsData } from '@/api/admin';

/** Absolute path check mirrors the server-side validation (POSIX + Windows). */
const isAbsolutePath = (p: string) => p.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(p);

/**
 * Electron preload bridge (electron/preload.js). Present when the admin page
 * is opened inside an Electron window; absent in a plain browser tab.
 */
interface ElectronBridge {
  selectFolder: () => Promise<string | null>;
}
const getElectronAPI = (): ElectronBridge | null => (window as any).electronAPI ?? null;

export default function AgentSettings() {
  const { t } = useTranslation(['agentSettings', 'common']);
  const [settings, setSettings] = useState<AgentSettingsData | null>(null);
  const [value, setValue] = useState('');
  const [newDir, setNewDir] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingDirs, setSavingDirs] = useState(false);
  const [browseOpen, setBrowseOpen] = useState(false);
  const [browseData, setBrowseData] = useState<{ current: string; parent: string | null; dirs: string[] } | null>(null);
  const [browseLoading, setBrowseLoading] = useState(false);

  useEffect(() => {
    fetchAgentSettings()
      .then((s) => {
        setSettings(s);
        setValue(s.maxSteps === null ? '' : String(s.maxSteps));
      })
      .catch((e: any) => toast.error(e.message))
      .finally(() => setLoading(false));
  }, []);

  const applySettings = (s: AgentSettingsData) => {
    setSettings(s);
    setValue(s.maxSteps === null ? '' : String(s.maxSteps));
  };

  const handleSave = async () => {
    const trimmed = value.trim();
    let next: number | null = null;
    if (trimmed !== '') {
      const n = Number(trimmed);
      if (!Number.isFinite(n) || n <= 0) {
        toast.error(t('invalid'));
        return;
      }
      next = Math.floor(n);
    }
    setSaving(true);
    try {
      applySettings(await saveAgentSettings({ maxSteps: next }));
      toast.success(t('saved'));
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    try {
      applySettings(await saveAgentSettings({ maxSteps: null }));
      toast.success(t('saved'));
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const updateDirs = async (dirs: string[]) => {
    setSavingDirs(true);
    try {
      applySettings(await saveAgentSettings({ extraWritableDirs: dirs }));
      toast.success(t('saved'));
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSavingDirs(false);
    }
  };

  const handleAddDir = async () => {
    const trimmed = newDir.trim();
    if (!trimmed) return;
    if (!isAbsolutePath(trimmed)) {
      toast.error(t('dirsInvalidPath'));
      return;
    }
    if (settings?.extraWritableDirs.includes(trimmed)) {
      toast.error(t('dirsDuplicate'));
      return;
    }
    setNewDir('');
    await updateDirs([...(settings?.extraWritableDirs ?? []), trimmed]);
  };

  const handleRemoveDir = async (dir: string) => {
    await updateDirs((settings?.extraWritableDirs ?? []).filter((d) => d !== dir));
  };

  const loadBrowse = (path?: string) => {
    setBrowseLoading(true);
    browseDirs(path)
      .then(setBrowseData)
      .catch((e: any) => toast.error(e.message))
      .finally(() => setBrowseLoading(false));
  };

  const confirmBrowse = async () => {
    if (!browseData) return;
    const dir = browseData.current;
    if (settings?.extraWritableDirs.includes(dir)) {
      toast.error(t('dirsDuplicate'));
      return;
    }
    setBrowseOpen(false);
    await updateDirs([...(settings?.extraWritableDirs ?? []), dir]);
  };

  /** Electron: native folder dialog; plain browser: server-side dir picker. */
  const openBrowse = async () => {
    const api = getElectronAPI();
    if (api?.selectFolder) {
      try {
        const dir = await api.selectFolder();
        if (!dir) return;
        if (settings?.extraWritableDirs.includes(dir)) {
          toast.error(t('dirsDuplicate'));
          return;
        }
        await updateDirs([...(settings?.extraWritableDirs ?? []), dir]);
      } catch (e: any) {
        toast.error(e?.message ?? String(e));
      }
      return;
    }
    setBrowseOpen(true);
    loadBrowse();
  };

  return (
    <div className="flex h-full flex-col">
      <main className="flex-1 overflow-auto p-6">
        <PageHeader title={t('title')} description={t('desc')} />

        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle>{t('maxStepsTitle')}</CardTitle>
            <p className="text-sm text-muted-foreground">{t('maxStepsDesc')}</p>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                {t('common:loading')}
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={1}
                    className="w-40"
                    placeholder={t('placeholder')}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    disabled={saving}
                  />
                  <Button onClick={handleSave} disabled={saving}>
                    {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                    {t('save')}
                  </Button>
                  {settings?.maxSteps != null && (
                    <Button variant="outline" onClick={handleClear} disabled={saving}>
                      <X className="mr-2 h-4 w-4" />
                      {t('clear')}
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{t('placeholderHint')}</p>

                {settings && (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-muted-foreground">{t('effective')}</span>
                    <Badge variant="secondary">{settings.effectiveDefault}</Badge>
                    <span className="text-muted-foreground">
                      {t(`source_${settings.source}`, { path: settings.filePath })}
                    </span>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">{t('fileHint')}</p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="max-w-xl mt-6">
          <CardHeader>
            <CardTitle>{t('dirsTitle')}</CardTitle>
            <p className="text-sm text-muted-foreground">{t('dirsDesc')}</p>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                {t('common:loading')}
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <Input
                    className="flex-1 font-mono text-xs"
                    placeholder={t('dirsAddPh')}
                    value={newDir}
                    onChange={(e) => setNewDir(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddDir();
                    }}
                    disabled={savingDirs}
                  />
                  <Button variant="outline" onClick={openBrowse} disabled={savingDirs}>
                    <FolderOpen className="mr-2 h-4 w-4" />
                    {t('dirsBrowse')}
                  </Button>
                  <Button variant="outline" onClick={handleAddDir} disabled={savingDirs || !newDir.trim()}>
                    {savingDirs ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="mr-2 h-4 w-4" />
                    )}
                    {t('dirsAdd')}
                  </Button>
                </div>
                {settings?.extraWritableDirs.length ? (
                  <ul className="space-y-2">
                    {settings.extraWritableDirs.map((dir) => (
                      <li key={dir} className="flex items-center gap-2 rounded-md border px-3 py-2">
                        <span className="min-w-0 flex-1 truncate font-mono text-xs">{dir}</span>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                          onClick={() => handleRemoveDir(dir)}
                          disabled={savingDirs}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">{t('dirsEmpty')}</p>
                )}
                <p className="text-xs text-muted-foreground">{t('dirsHint')}</p>
              </>
            )}
          </CardContent>
        </Card>

        <Dialog open={browseOpen} onOpenChange={setBrowseOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{t('dirsPickTitle')}</DialogTitle>
            </DialogHeader>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => loadBrowse(browseData?.parent ?? undefined)}
                disabled={!browseData?.parent || browseLoading}
              >
                <ArrowUp className="mr-1 h-4 w-4" />
                {t('dirsParent')}
              </Button>
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
                {browseData?.current ?? '…'}
              </span>
            </div>
            <div className="max-h-64 overflow-auto rounded-md border">
              {browseLoading ? (
                <div className="flex items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t('common:loading')}
                </div>
              ) : browseData?.dirs.length ? (
                <ul>
                  {browseData.dirs.map((dir) => (
                    <li key={dir}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs hover:bg-accent"
                        onClick={() => loadBrowse(dir)}
                      >
                        <FolderOpen className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate font-mono">{dir.split('/').pop() || dir}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="p-6 text-center text-sm text-muted-foreground">{t('dirsNoSub')}</p>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setBrowseOpen(false)}>
                {t('common:cancel')}
              </Button>
              <Button onClick={confirmBrowse} disabled={!browseData || browseLoading}>
                {t('dirsSelect')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}
