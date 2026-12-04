import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import {
  Plus,
  Trash2,
  RefreshCw,
  Star,
  ExternalLink,
  Loader2,
  Eye,
  EyeOff,
  Search,
  X,
  Server,
  Settings,
  Pencil,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import {
  applyImagePreset,
  getImagePresets,
  getImageProvider,
  getImageProviders,
  isBailianImageBaseUrlConfigured,
  isLegacyDashscopeCompatImageBaseUrl,
  loadImageProviderCatalog,
  matchPresetId,
  normalizeCloudImageBaseUrl,
  presetsForProvider,
  resolveProviderId,
  type ImageModelPreset,
  type ImageProviderPreset,
} from '@/service/image-catalog';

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

interface FormState {
  id?: number;
  providerId: string;
  presetId: string;
  model: string;
  provider: string;
  adapter: string;
  baseUrl: string;
  apiKey: string;
  capabilityGenerate: boolean;
  capabilityEdit: boolean;
}

function formFromRecord(row: ImageModelRecord): FormState {
  const providerId = resolveProviderId(row.provider);
  const presetId = matchPresetId(providerId, row.model);
  return {
    id: row.id,
    providerId,
    presetId,
    model: row.model,
    provider: row.provider || providerId,
    adapter: row.adapter || 'openai-generations',
    baseUrl:
      normalizeCloudImageBaseUrl(providerId, row.baseUrl) ||
      getImageProvider(providerId)?.defaultBaseUrl ||
      '',
    apiKey: row.apiKey || '',
    capabilityGenerate: row.capabilities?.includes('generate') ?? true,
    capabilityEdit: row.capabilities?.includes('edit') ?? false,
  };
}

function presetLabel(preset: ImageModelPreset | undefined, model: string) {
  return preset?.label || model;
}

const PROVIDER_BASE_URL_KEY = 'enterprise-chat.imageModels.baseUrl';
const PROVIDER_API_KEY_KEY = 'enterprise-chat.imageModels.apiKey';
const LAST_PROVIDER_KEY = 'enterprise-chat.imageModels.lastProvider';

function readProviderDraft(providerId: string, kind: 'baseUrl' | 'apiKey'): string {
  if (providerId === 'all') return '';
  const key = kind === 'baseUrl' ? PROVIDER_BASE_URL_KEY : PROVIDER_API_KEY_KEY;
  try {
    return localStorage.getItem(`${key}.${providerId}`) || '';
  } catch {
    return '';
  }
}

function isProviderBaseUrlInvalid(providerId: string, baseUrl: string): boolean {
  if (!getImageProvider(providerId)?.requiresWorkspaceBaseUrl) return false;
  return !isBailianImageBaseUrlConfigured(baseUrl);
}

/** Provider panel Base URL: drop dashscope compat / empty, fall back to preset example. */
function resolveProviderPanelBaseUrl(providerId: string, raw?: string): string {
  const def = getImageProvider(providerId)?.defaultBaseUrl || '';
  const u = (raw || '').trim();
  if (!u || isLegacyDashscopeCompatImageBaseUrl(u)) return def;
  if (getImageProvider(providerId)?.requiresWorkspaceBaseUrl) {
    return normalizeCloudImageBaseUrl(providerId, u);
  }
  return u;
}

function ImageBaseUrlField({
  providerId,
  value,
  onChange,
  t,
  id = 'image-base-url',
}: {
  providerId: string;
  value: string;
  onChange: (v: string) => void;
  t: (key: string) => string;
  id?: string;
}) {
  const placeholder = getImageProvider(providerId)?.defaultBaseUrl || 'https://...';
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{t('baseUrl')}</Label>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="font-mono text-xs"
      />
      {getImageProvider(providerId)?.requiresWorkspaceBaseUrl ? (
        <p className="text-xs text-muted-foreground leading-relaxed">
          {providerId === 'qianwen' ? t('baseUrlHintQianwen') : t('baseUrlHintAliyun')}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">{t('baseUrlHintDefault')}</p>
      )}
    </div>
  );
}

export default function ImageModels() {
  const { t } = useTranslation('imageModels');
  const [list, setList] = useState<ImageModelRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [catalogReady, setCatalogReady] = useState(false);
  const [selectedProviderId, setSelectedProviderId] = useState(() => {
    try {
      const last = sessionStorage.getItem(LAST_PROVIDER_KEY);
      return last && last !== 'all' ? last : 'all';
    } catch {
      return 'all';
    }
  });
  const [apiKey, setApiKey] = useState('');
  const [providerBaseUrl, setProviderBaseUrl] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [presetRows, setPresetRows] = useState<ImageModelPreset[]>([]);
  const [presetList, setPresetList] = useState<ImageModelPreset[]>([]);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [saving, setSaving] = useState(false);
  const persistProviderBaseUrl = useCallback(
    (providerId: string, value: string) => {
      if (providerId === 'all') return;
      try {
        if (value.trim()) {
          localStorage.setItem(`${PROVIDER_BASE_URL_KEY}.${providerId}`, value);
        } else {
          localStorage.removeItem(`${PROVIDER_BASE_URL_KEY}.${providerId}`);
        }
      } catch {
        /* ignore */
      }
    },
    [],
  );

  const persistProviderApiKey = useCallback((providerId: string, value: string) => {
    if (providerId === 'all') return;
    try {
      if (value.trim()) {
        localStorage.setItem(`${PROVIDER_API_KEY_KEY}.${providerId}`, value);
      } else {
        localStorage.removeItem(`${PROVIDER_API_KEY_KEY}.${providerId}`);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const setApiKeyPersist = useCallback(
    (value: string) => {
      setApiKey(value);
      persistProviderApiKey(selectedProviderId, value);
    },
    [persistProviderApiKey, selectedProviderId],
  );

  const setProviderBaseUrlPersist = useCallback(
    (value: string) => {
      setProviderBaseUrl(value);
      persistProviderBaseUrl(selectedProviderId, value);
    },
    [persistProviderBaseUrl, selectedProviderId],
  );

  useEffect(() => {
    if (!catalogReady) return;
    if (selectedProviderId === 'all') {
      setProviderBaseUrl('');
      return;
    }
    let stored = '';
    try {
      stored = localStorage.getItem(`${PROVIDER_BASE_URL_KEY}.${selectedProviderId}`) || '';
    } catch {
      stored = '';
    }
    const next = resolveProviderPanelBaseUrl(selectedProviderId, stored);
    setProviderBaseUrl(next);
    if (next.trim()) {
      persistProviderBaseUrl(selectedProviderId, next);
    }
  }, [selectedProviderId, persistProviderBaseUrl, catalogReady]);

  useEffect(() => {
    if (!catalogReady) return;
    if (selectedProviderId === 'all') return;
    const current = providerBaseUrl.trim();
    const needsWorkspace = getImageProvider(selectedProviderId)?.requiresWorkspaceBaseUrl;
    if (current && (!needsWorkspace || isBailianImageBaseUrlConfigured(current))) return;

    const fromList = list.find(
      (r) => resolveProviderId(r.provider) === selectedProviderId && r.baseUrl,
    )?.baseUrl;
    const next = resolveProviderPanelBaseUrl(
      selectedProviderId,
      fromList || current || undefined,
    );
    if (!next || next === current) return;
    setProviderBaseUrl(next);
    persistProviderBaseUrl(selectedProviderId, next);
  }, [list, selectedProviderId, providerBaseUrl, persistProviderBaseUrl, catalogReady]);

  const sidebarProviders = useMemo(() => {
    const builtin = getImageProviders().filter((p) => p.id !== 'custom');
    // custom 条目在 catalog 加载完成前不存在，不能把 undefined 混进列表
    const custom = getImageProvider('custom');
    return [
      { id: 'all', name: t('allProviders'), defaultBaseUrl: '' } as ImageProviderPreset,
      ...builtin,
      ...(custom ? [custom] : []),
    ];
  }, [t, catalogReady]);

  const selectedProvider = useMemo(
    () => sidebarProviders.find((p) => p.id === selectedProviderId),
    [sidebarProviders, selectedProviderId],
  );

  const configuredMap = useMemo(() => {
    const map = new Map<string, ImageModelRecord>();
    for (const row of list) {
      const pid = resolveProviderId(row.provider);
      map.set(`${pid}_${row.model}`, row);
    }
    return map;
  }, [list]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const data = await fetchImageModels();
      setList(data?.list || []);
    } catch (e: any) {
      toast.error(e?.message || t('loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let alive = true;
    loadImageProviderCatalog()
      .then(() => {
        if (alive) setCatalogReady(true);
      })
      .catch((e: any) => {
        toast.error(e?.message || t('loadFailed'));
      });
    return () => {
      alive = false;
    };
  }, [t]);

  const syncPresetsForProvider = useCallback((providerId: string) => {
    if (providerId === 'all') return;
    if (!catalogReady) return;
    const rows = providerId === 'custom' ? [] : presetsForProvider(providerId);
    setPresetList(rows);
    setPresetRows(rows);
  }, [catalogReady]);

  const syncApiKeyForProvider = useCallback(
    (providerId: string) => {
      if (providerId === 'all') {
        setApiKey('');
        return;
      }
      const stored = readProviderDraft(providerId, 'apiKey');
      const hit = list.find((r) => resolveProviderId(r.provider) === providerId && r.apiKey);
      const fromDb = hit?.apiKey || '';
      const next = stored || fromDb;
      setApiKey(next);
      if (next && !stored && fromDb) {
        persistProviderApiKey(providerId, fromDb);
      }
    },
    [list, persistProviderApiKey],
  );

  const onSelectProvider = (id: string) => {
    setSelectedProviderId(id);
    setSearchQuery('');
    try {
      sessionStorage.setItem(LAST_PROVIDER_KEY, id);
    } catch {
      /* ignore */
    }
    syncPresetsForProvider(id);
    syncApiKeyForProvider(id);
  };

  useEffect(() => {
    if (selectedProviderId !== 'all') {
      syncPresetsForProvider(selectedProviderId);
      syncApiKeyForProvider(selectedProviderId);
    }
  }, [list, selectedProviderId, syncPresetsForProvider, syncApiKeyForProvider]);

  const configuredCount = (providerId: string) => {
    if (providerId === 'all') return list.length;
    return list.filter((r) => resolveProviderId(r.provider) === providerId).length;
  };

  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSearchQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchQuery(value);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      if (value.trim()) {
        const q = value.toLowerCase();
        setPresetRows(
          presetList.filter(
            (p) =>
              p.label.toLowerCase().includes(q) ||
              p.model.toLowerCase().includes(q) ||
              (p.description || '').toLowerCase().includes(q),
          ),
        );
      } else {
        setPresetRows(presetList);
      }
    }, 300);
  };

  useEffect(() => () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
  }, []);

  const capLabel = (caps?: string[]) => {
    const hasG = caps?.includes('generate');
    const hasE = caps?.includes('edit');
    if (hasG && hasE) return t('capBoth');
    if (hasE) return t('capEdit');
    if (hasG) return t('capGenerate');
    return '—';
  };

  const handleTogglePreset = async (preset: ImageModelPreset) => {
    const providerId = selectedProviderId;
    if (providerId === 'all') return;
    const key = `${providerId}_${preset.model}`;
    const existing = configuredMap.get(key);
    setTogglingId(preset.id);
    try {
      if (existing) {
        await removeImageModel({ id: existing.id, model: existing.model, provider: existing.provider });
        toast.success(t('removed'));
      } else {
        if (!apiKey.trim()) {
          toast.error(t('apiKeyRequired'));
          return;
        }
        const applied = applyImagePreset(preset);
        const appliedBaseUrl = resolveProviderPanelBaseUrl(
          providerId,
          (providerBaseUrl || applied.baseUrl || '').trim(),
        );
        if (isProviderBaseUrlInvalid(providerId, appliedBaseUrl)) {
          toast.error(t('baseUrlRequiredAliyun'));
          return;
        }
        await addImageModel({
          model: applied.model,
          provider: providerId,
          adapter: applied.adapter,
          baseUrl: appliedBaseUrl || undefined,
          apiKey: apiKey.trim(),
          capabilityGenerate: applied.capabilityGenerate,
          capabilityEdit: applied.capabilityEdit,
        });
        toast.success(t('saved'));
      }
      await load();
    } catch (e: any) {
      toast.error(e?.message || t('updateFailed'));
      await load();
    } finally {
      setTogglingId(null);
    }
  };

  const openCustomAdd = () => {
    setForm({
      id: undefined,
      providerId: selectedProviderId === 'all' ? 'custom' : selectedProviderId,
      presetId: 'custom',
      model: '',
      provider: selectedProviderId === 'custom' ? '' : selectedProviderId,
      adapter: 'openai-generations',
      baseUrl: providerBaseUrl || getImageProvider(selectedProviderId)?.defaultBaseUrl || '',
      apiKey: apiKey,
      capabilityGenerate: true,
      capabilityEdit: false,
    });
    setShowAdvanced(false);
    setOpen(true);
  };

  const openEdit = (row: ImageModelRecord) => {
    setForm(formFromRecord(row));
    setShowAdvanced(false);
    setOpen(true);
  };

  const saveForm = async () => {
    if (!form) return;
    if (!form.model.trim()) {
      toast.error(t('modelRequired'));
      return;
    }
    if (!form.id && !form.apiKey.trim()) {
      toast.error(t('apiKeyRequired'));
      return;
    }
    const baseUrlTrimmed = form.baseUrl.trim();
    if (isProviderBaseUrlInvalid(form.providerId, baseUrlTrimmed)) {
      toast.error(t('baseUrlRequiredAliyun'));
      return;
    }
    try {
      setSaving(true);
      await addImageModel({
        id: form.id,
        model: form.model.trim(),
        provider: (form.provider || form.providerId || 'custom').trim() || undefined,
        adapter: form.adapter,
        baseUrl: baseUrlTrimmed || undefined,
        apiKey: form.apiKey.trim() || undefined,
        capabilityGenerate: form.capabilityGenerate,
        capabilityEdit: form.capabilityEdit,
      });
      toast.success(t('saved'));
      setOpen(false);
      setForm(null);
      await load();
    } catch (e: any) {
      toast.error(e?.message || t('updateFailed'));
    } finally {
      setSaving(false);
    }
  };

  const providerSite =
    selectedProvider && selectedProvider.id !== 'all'
      ? getImageProvider(selectedProvider.id)?.siteUrl
      : undefined;

  const isCustomPreset = form?.presetId === 'custom' || form?.providerId === 'custom';

  if ((loading && list.length === 0) || !catalogReady) {
    return (
      <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
        <span>{t('loading')}</span>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col overflow-hidden">
      <div className="flex flex-1 overflow-hidden bg-background">
        {/* Left: providers */}
        <div className="flex w-72 flex-col border-r bg-muted/30 p-0">
          <div className="flex shrink-0 items-center justify-between px-4 py-3 border-b">
            <h2 className="text-lg font-semibold">{t('providers')}</h2>
            <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
            {sidebarProviders.map((provider) => {
              const count = configuredCount(provider.id);
              return (
                <div
                  key={provider.id}
                  className={`flex cursor-pointer items-center justify-between rounded-md px-3 py-2 transition-colors ${
                    selectedProviderId === provider.id
                      ? 'bg-accent text-accent-foreground'
                      : 'hover:bg-accent'
                  }`}
                  onClick={() => onSelectProvider(provider.id)}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{provider.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {provider.id === 'all'
                        ? t('allConfiguredSubtitle', { count })
                        : provider.defaultBaseUrl || t('notConfigured')}
                    </p>
                  </div>
                  {count > 0 && (
                    <Badge variant="secondary" className="ml-2 shrink-0">
                      {count}
                    </Badge>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right */}
        <div className="flex min-w-0 flex-1 flex-col overflow-y-auto p-6">
          {!selectedProvider && (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <Server className="mb-4 h-12 w-12 text-muted-foreground" />
              <h3 className="mb-2 text-lg font-medium">{t('selectProvider')}</h3>
              <p className="text-muted-foreground">{t('selectProviderDesc')}</p>
            </div>
          )}

          {selectedProvider?.id === 'all' && (
            <div className="flex h-full flex-col">
              <div className="mb-4 flex shrink-0 items-center justify-between">
                <h1 className="text-lg font-bold">{t('allConfigured')}</h1>
                <Button size="sm" variant="outline" onClick={openCustomAdd}>
                  <Plus className="h-4 w-4 mr-1" />
                  {t('addCustom')}
                </Button>
              </div>
              {list.length > 0 ? (
                <div className="grid min-h-0 flex-1 grid-cols-1 content-start gap-3 overflow-y-auto lg:grid-cols-2">
                  {list.map((row) => {
                    const pid = resolveProviderId(row.provider);
                    const preset = getImagePresets().find(
                      (p) => p.providerId === pid && p.model === row.model,
                    );
                    return (
                      <div
                        key={row.id}
                        className="flex flex-col gap-2 rounded-md border px-4 py-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-medium">
                              {presetLabel(preset, row.model)}
                            </h3>
                            <p className="truncate text-xs text-muted-foreground">{row.model}</p>
                            {row.baseUrl && (
                              <p className="truncate text-[11px] font-mono text-muted-foreground/90">
                                {row.baseUrl}
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 w-8"
                              onClick={() => openEdit(row)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={async () => {
                                await removeImageModel({
                                  id: row.id,
                                  model: row.model,
                                  provider: row.provider,
                                });
                                toast.success(t('removed'));
                                await load();
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge variant="outline">
                            {getImageProvider(pid)?.name || row.provider}
                          </Badge>
                          <Badge variant="secondary">{capLabel(row.capabilities)}</Badge>
                          {row.isDefaultGenerate && <Badge>{t('defaultGenerate')}</Badge>}
                          {row.isDefaultEdit && <Badge>{t('defaultEdit')}</Badge>}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {row.capabilities?.includes('generate') && !row.isDefaultGenerate && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="h-7 text-xs"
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
                              size="sm"
                              variant="secondary"
                              className="h-7 text-xs"
                              onClick={async () => {
                                await setDefaultImageEdit(row.id);
                                toast.success(t('setDefaultEdit'));
                                await load();
                              }}
                            >
                              {t('defaultEdit')}
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="m-auto flex flex-col items-center justify-center text-center">
                  <Settings className="mb-4 h-12 w-12 text-muted-foreground" />
                  <h3 className="mb-2 text-lg font-medium">{t('empty')}</h3>
                  <p className="max-w-sm text-muted-foreground">{t('noConfiguredDesc')}</p>
                </div>
              )}
            </div>
          )}

          {selectedProvider && selectedProvider.id !== 'all' && (
            <div className="flex h-full flex-col">
              <h1 className="mb-1 shrink-0 text-lg font-bold">
                {t('providerModels', { name: selectedProvider.name })}
              </h1>
              {providerSite && (
                <a
                  href={providerSite}
                  target="_blank"
                  rel="noreferrer"
                  className="mb-4 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                >
                  {t('getApiKey')}
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}

              <div className="mb-4 grid shrink-0 grid-cols-1 gap-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="image-api-key">API Key</Label>
                    <div className="relative">
                      <Input
                        id="image-api-key"
                        type={showApiKey ? 'text' : 'password'}
                        value={apiKey}
                        onChange={(e) => setApiKeyPersist(e.target.value)}
                        className="pr-10"
                        placeholder="sk-..."
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                        onClick={() => setShowApiKey(!showApiKey)}
                      >
                        {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    </div>
                  </div>
                  {selectedProvider.id !== 'custom' && (
                    <div className="space-y-2">
                      <Label htmlFor="image-model-search">{t('searchModel')}</Label>
                    <div className="relative">
                      <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="image-model-search"
                        placeholder={t('searchModelPh')}
                        value={searchQuery}
                        onChange={onSearchQueryChange}
                        className="pl-8"
                      />
                      {searchQuery && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                          onClick={() => {
                            setSearchQuery('');
                            setPresetRows(presetList);
                          }}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                  )}
                </div>
                <ImageBaseUrlField
                  id="image-provider-base-url"
                  providerId={selectedProvider.id}
                  value={providerBaseUrl}
                  onChange={setProviderBaseUrlPersist}
                  t={t}
                />
              </div>

              {selectedProvider.id === 'custom' ? (
                <div className="flex flex-col gap-4">
                  <Button size="sm" className="w-fit" onClick={openCustomAdd}>
                    <Plus className="h-4 w-4 mr-1" />
                    {t('addCustom')}
                  </Button>
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {list
                      .filter((r) => resolveProviderId(r.provider) === 'custom')
                      .map((row) => (
                        <div
                          key={row.id}
                          className="flex items-center justify-between rounded-md border px-4 py-3"
                        >
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-medium">{row.model}</h3>
                            <Badge variant="secondary" className="mt-1">
                              {capLabel(row.capabilities)}
                            </Badge>
                          </div>
                          <div className="flex gap-1">
                            <Button size="sm" variant="ghost" onClick={() => openEdit(row)}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive"
                              onClick={async () => {
                                await removeImageModel({
                                  id: row.id,
                                  model: row.model,
                                  provider: row.provider,
                                });
                                toast.success(t('removed'));
                                await load();
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              ) : presetRows.length > 0 ? (
                <div className="grid min-h-0 flex-1 grid-cols-1 content-start gap-3 overflow-y-auto lg:grid-cols-2">
                  {presetRows.map((preset) => {
                    const key = `${selectedProviderId}_${preset.model}`;
                    const configured = configuredMap.get(key);
                    const checked = !!configured;
                    return (
                      <div
                        key={preset.id}
                        className="flex items-center justify-between gap-3 rounded-md border px-4 py-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <h3 className="truncate text-sm font-medium">{preset.label}</h3>
                            {preset.popular && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                {t('popular')}
                              </Badge>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {preset.description || preset.model}
                          </p>
                          {checked && configured && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              <Badge variant="secondary" className="text-[10px]">
                                {capLabel(configured.capabilities)}
                              </Badge>
                              {configured.isDefaultGenerate && (
                                <Badge className="text-[10px]">{t('defaultGenerate')}</Badge>
                              )}
                              {configured.isDefaultEdit && (
                                <Badge className="text-[10px]">{t('defaultEdit')}</Badge>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {checked && configured && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8"
                              onClick={() => openEdit(configured)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          )}
                          <Switch
                            checked={checked}
                            disabled={togglingId === preset.id}
                            onCheckedChange={() => void handleTogglePreset(preset)}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="m-auto flex flex-col items-center justify-center text-center">
                  <Settings className="mb-4 h-12 w-12 text-muted-foreground" />
                  <h3 className="mb-2 text-lg font-medium">{t('noPresets')}</h3>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <Dialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) setForm(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{form?.id ? t('editModel') : t('addModel')}</DialogTitle>
            <DialogDescription>{t('wizardHint')}</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="space-y-4 py-2">
              {(isCustomPreset || form.providerId === 'custom') && (
                <div className="space-y-2">
                  <Label>{t('model')}</Label>
                  <Input
                    value={form.model}
                    onChange={(e) => setForm({ ...form, model: e.target.value })}
                    placeholder="dall-e-3"
                  />
                </div>
              )}

              {!isCustomPreset && form.presetId !== 'custom' && (
                <p className="text-sm text-muted-foreground">
                  {getImagePresets().find((p) => p.id === form.presetId)?.label || form.model}
                  <span className="block text-xs font-mono">{form.model}</span>
                </p>
              )}

              <div className="space-y-2">
                <Label>API Key</Label>
                <Input
                  type="password"
                  value={form.apiKey}
                  onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
                  placeholder={form.id ? t('apiKeyEditPlaceholder') : 'sk-...'}
                />
              </div>

              <ImageBaseUrlField
                providerId={form.providerId}
                value={form.baseUrl}
                onChange={(v) => setForm({ ...form, baseUrl: v })}
                t={t}
              />

              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <Label>{t('capGenerate')}</Label>
                  <Switch
                    checked={form.capabilityGenerate}
                    onCheckedChange={(v) => setForm({ ...form, capabilityGenerate: v })}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Label>{t('capEdit')}</Label>
                  <Switch
                    checked={form.capabilityEdit}
                    onCheckedChange={(v) => setForm({ ...form, capabilityEdit: v })}
                  />
                </div>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="px-0 text-xs text-muted-foreground"
                onClick={() => setShowAdvanced((v) => !v)}
              >
                {showAdvanced ? t('hideAdvanced') : t('showAdvanced')}
              </Button>

              {showAdvanced && (
                <div className="space-y-3 rounded-md border p-3 bg-muted/30">
                  <div>
                    <Label>{t('adapter')}</Label>
                    <select
                      className="w-full border rounded-md h-9 px-2 text-sm bg-background"
                      value={form.adapter}
                      onChange={(e) => setForm({ ...form, adapter: e.target.value })}
                    >
                      {ADAPTERS.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {form.providerId === 'custom' && (
                    <div>
                      <Label>{t('provider')}</Label>
                      <Input
                        value={form.provider}
                        onChange={(e) => setForm({ ...form, provider: e.target.value })}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              {t('cancel')}
            </Button>
            <Button onClick={() => void saveForm()} disabled={saving || !form}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
