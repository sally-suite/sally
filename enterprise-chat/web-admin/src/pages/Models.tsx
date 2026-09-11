import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import {
  Plus,
  RefreshCw,
  Trash2,
  Settings,
  Loader2,
  Eye,
  EyeOff,
  Search,
  X,
  Server,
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
  fetchProviders,
  addProvider,
  removeProvider,
  fetchProviderModels,
  fetchModels,
  addModel,
  removeModel,
} from '@/api/admin';
import { KNOWN_PROVIDERS } from '@/constants/providers';
import type { ProviderRow, ProviderModelRow } from '@/types';

interface AdminModel {
  id: string;
  name: string;
  providerId: string;
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
}

interface ProviderForm {
  provider: string;
  baseUrl: string;
  apiKey: string;
}

interface ModelForm {
  name: string;
  baseUrl: string;
  apiKey: string;
}

export default function Models() {
  const { t } = useTranslation('models');
  // Providers (left sidebar)
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState<string>('');
  const [apiKey, setApiKey] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Available models for the selected provider + configured admin models
  const [models, setModels] = useState<ProviderModelRow[]>([]);
  const [modelList, setModelList] = useState<ProviderModelRow[]>([]);
  const [selectedModels, setSelectedModels] = useState<AdminModel[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Loading states
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [isAddingProvider, setIsAddingProvider] = useState(false);
  const [isAddingModel, setIsAddingModel] = useState(false);

  // Dialogs
  const [addProviderOpen, setAddProviderOpen] = useState(false);
  const [addModelOpen, setAddModelOpen] = useState(false);
  const [newProvider, setNewProvider] = useState<ProviderForm>({ provider: '', baseUrl: '', apiKey: '' });
  const [newModel, setNewModel] = useState<ModelForm>({ name: '', baseUrl: '', apiKey: '' });

  const selectedProvider = useMemo(
    () => providers.find((p) => p.id === selectedProviderId),
    [providers, selectedProviderId]
  );

  // providerId_modelId -> configured
  const modelMap = useMemo(() => {
    return selectedModels.reduce<Record<string, boolean>>((acc, m) => {
      acc[m.providerId + '_' + m.id] = true;
      return acc;
    }, {});
  }, [selectedModels]);

  // ── Providers ────────────────────────────────────────
  const loadProviders = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await fetchProviders();
      // Known providers that haven't been configured yet (no apiKey)
      const unsetProviders = KNOWN_PROVIDERS.filter(
        (item) => !data.some((p) => p.id === item.id)
      );
      const list = [
        { id: 'all', name: 'All', baseUrl: '', apiKey: '', siteUrl: '' } as ProviderRow,
        ...data.concat(unsetProviders as ProviderRow[]),
      ];
      setProviders(list);
      setSelectedProviderId((prev) => prev || list[0]?.id || '');
    } catch (e: any) {
      toast.error(e.message || t('loadProvidersFailed'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProviders();
  }, [loadProviders]);

  // Load configured (admin) models once
  const loadSelectedModels = useCallback(async () => {
    try {
      const list = await fetchModels();
      setSelectedModels(
        list.map((m) => ({
          id: m.model,
          name: m.name || m.model,
          providerId: m.provider,
          enabled: true,
          baseUrl: m.baseUrl || '',
          apiKey: m.apiKey || '',
        }))
      );
    } catch (e: any) {
      toast.error(e.message || t('loadConfiguredFailed'));
    }
  }, []);

  useEffect(() => {
    loadSelectedModels();
  }, [loadSelectedModels]);

  // Load available models whenever the selected provider changes
  const loadModels = useCallback(async () => {
    try {
      setIsLoadingModels(true);
      setModels([]);
      setModelList([]);
      const list = await fetchProviderModels(selectedProviderId);
      setModels(list);
      setModelList(list);
    } catch (e: any) {
      toast.error(e.message || t('loadListFailed'));
    } finally {
      setIsLoadingModels(false);
    }
  }, [selectedProviderId]);

  useEffect(() => {
    if (selectedProviderId && selectedProviderId !== 'all') {
      loadModels();
    }
  }, [selectedProviderId, loadModels]);

  const onSelectProvider = (id: string) => {
    setSelectedProviderId(id);
    const provider = providers.find((p) => p.id === id);
    setApiKey(provider?.apiKey || '');
    setSearchQuery('');
    setModels([]);
  };


  const handleAddProvider = async () => {
    if (!newProvider.provider || !newProvider.baseUrl || !newProvider.apiKey) {
      toast.error(t('fillAllFields'));
      return;
    }
    try {
      setIsAddingProvider(true);
      const added = await addProvider({
        id: newProvider.provider,
        name: newProvider.provider,
        baseUrl: newProvider.baseUrl,
        apiKey: newProvider.apiKey,
      });
      setProviders((prev) => [
        ...prev.filter((p) => p.id !== added.id),
        { ...added, name: added.name || added.id, baseUrl: added.baseUrl || '' },
      ]);
      setNewProvider({ provider: '', baseUrl: '', apiKey: '' });
      setAddProviderOpen(false);
      if (selectedProviderId === 'all') {
        setSelectedProviderId(added.id);
        setApiKey(added.apiKey || '');
      }
      toast.success(t('providerAdded'));
    } catch (e: any) {
      toast.error(e.message || t('addProviderFailed'));
    } finally {
      setIsAddingProvider(false);
    }
  };

  const handleDeleteProvider = async (id: string) => {
    try {
      setDeletingId(id);
      await removeProvider(id);
      setProviders((prev) => prev.filter((p) => p.id !== id));
      if (selectedProviderId === id) {
        const remaining = providers.filter((p) => p.id !== id);
        setSelectedProviderId(remaining[0]?.id || 'all');
      }
      toast.success(t('providerDeleted'));
      loadSelectedModels();
    } catch (e: any) {
      toast.error(e.message || t('deleteProviderFailed'));
    } finally {
      setDeletingId(null);
    }
  };

  // ── Models ───────────────────────────────────────────
  const handleModelToggle = async (model: ProviderModelRow) => {
    if (!selectedProvider || selectedProvider.id === 'all') return;
    const key = selectedProvider.id + '_' + model.id;
    try {
      if (modelMap[key]) {
        setSelectedModels((prev) =>
          prev.filter((m) => !(m.providerId === selectedProvider.id && m.id === model.id))
        );
        await removeModel({ provider: selectedProvider.id, model: model.id });
      } else {
        setSelectedModels((prev) => [
          ...prev,
          {
            id: model.id,
            name: model.id,
            providerId: selectedProvider.id,
            enabled: true,
            baseUrl: selectedProvider.baseUrl || '',
            apiKey,
          },
        ]);
        await addModel({
          model: model.id,
          provider: selectedProvider.id,
          baseUrl: selectedProvider.baseUrl || '',
          apiKey,
        });
      }
    } catch (e: any) {
      toast.error(e.message || t('updateModelFailed'));
      loadSelectedModels();
    }
  };


  const handleDeleteModel = async (model: AdminModel) => {
    try {
      setSelectedModels((prev) =>
        prev.filter((m) => !(m.providerId === model.providerId && m.id === model.id))
      );
      await removeModel({ provider: model.providerId, model: model.id });
      toast.success(t('modelDeleted'));
    } catch (e: any) {
      toast.error(e.message || t('deleteModelFailed'));
      loadSelectedModels();
    }
  };

  const handleAddModel = async () => {
    if (!newModel.name || !newModel.baseUrl || !newModel.apiKey) {
      toast.error(t('fillAllFields'));
      return;
    }
    try {
      setIsAddingModel(true);
      await addModel({
        model: newModel.name.trim(),
        provider: 'custom',
        baseUrl: newModel.baseUrl.trim(),
        apiKey: newModel.apiKey.trim(),
      });
      setNewModel({ name: '', baseUrl: '', apiKey: '' });
      setAddModelOpen(false);
      await loadSelectedModels();
      toast.success(t('modelAdded'));
    } catch (e: any) {
      toast.error(e.message || t('addModelFailed'));
    } finally {
      setIsAddingModel(false);
    }
  };

  const onApiKeyChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setApiKey(value);
    if (!value || !selectedProvider || selectedProvider.id === 'all') return;
    try {
      const updated = await addProvider({
        id: selectedProvider.id,
        name: selectedProvider.name,
        baseUrl: selectedProvider.baseUrl || '',
        apiKey: value,
      });
      setProviders((prev) => prev.map((p) => (p.id === updated.id ? { ...p, apiKey: value } : p)));
      loadModels();
    } catch (err: any) {
      toast.error(err.message || t('saveKeyFailed'));
    }
  };

  // Debounced search
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSearchQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchQuery(value);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      if (value) {
        setModels(modelList.filter((m) => m.id && m.id.toLowerCase().includes(value.toLowerCase())));
      } else {
        setModels(modelList);
      }
    }, 600);
  };

  useEffect(() => () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
  }, []);


  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
        <span>{t('loading')}</span>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex  h-[calc(100vh-3.5rem)] items-center justify-center">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span>{t('loading')}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex  h-[calc(100vh-3.5rem)] flex-col overflow-hidden">
      <div className="flex flex-1 overflow-hidden bg-background">
        {/* Left Sidebar - Providers */}
        <div className="flex w-72 flex-col border-r bg-muted/30 p-0">
          <div className="flex shrink-0 items-center justify-between px-4 py-2">
            <h2 className="px-2 text-lg font-semibold">{t('providers')}</h2>
            <Button size="sm" variant="outline" onClick={() => setAddProviderOpen(true)}>
              <Plus className="h-4 w-4" /> {t('newBtn')}
            </Button>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
            {providers.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center text-muted-foreground">
                <Settings className="mb-2 h-8 w-8" />
                <p className="text-sm">{t('noProviders')}</p>
              </div>
            ) : (
              providers.map((provider) => (
                <div
                  key={provider.id}
                  className={`group flex cursor-pointer items-center justify-between rounded-md px-3 py-2 transition-colors ${selectedProviderId === provider.id
                    ? 'bg-accent text-accent-foreground'
                    : 'hover:bg-accent'
                    }`}
                  onClick={() => onSelectProvider(provider.id)}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{provider.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {provider.baseUrl || t('notConfigured')}
                    </p>
                  </div>
                  {provider.id !== 'all' && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 w-7 shrink-0 text-destructive hover:text-destructive"
                          disabled={deletingId === provider.id}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {deletingId === provider.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent onClick={(e) => e.stopPropagation()}>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{t('deleteProviderTitle')}</AlertDialogTitle>
                          <AlertDialogDescription>
                            {t('deleteProviderDesc')}
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleDeleteProvider(provider.id)}>
                            {t('delete')}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              ))
            )}
          </div>
        </div>


        {/* Right Content - Models */}
        <div className="flex min-w-0 flex-1 flex-col overflow-y-auto p-6">
          {!selectedProvider && (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <Server className="mb-4 h-12 w-12 text-muted-foreground" />
              <h3 className="mb-2 text-lg font-medium">{t('selectProvider')}</h3>
              <p className="text-muted-foreground">{t('selectProviderDesc')}</p>
            </div>
          )}

          {/* All configured models */}
          {selectedProvider && selectedProvider.id === 'all' && (
            <div className="flex h-full flex-col">
              <div className="mb-4 flex shrink-0 items-center justify-between">
                <h1 className="text-lg font-bold">{t('allConfigured')}</h1>
                <Button size="sm" variant="outline" onClick={() => setAddModelOpen(true)}>
                  <Plus className="h-4 w-4" /> {t('addModel')}
                </Button>
              </div>
              {
                selectedModels.length > 0 && (
                  <div className="grid min-h-0 flex-1 grid-cols-1 content-start gap-3 overflow-y-auto md:grid-cols-2">
                    {
                      selectedModels.map((model) => (
                        <div
                          key={model.providerId + '_' + model.id}
                          className="flex items-center justify-between rounded-md border px-4 py-3"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <h3 className="truncate text-sm font-medium">{model.name || model.id}</h3>
                            {model.providerId && <Badge variant="secondary">{model.providerId}</Badge>}
                          </div>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 shrink-0 text-destructive hover:text-destructive"
                            onClick={() => handleDeleteModel(model)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))
                    }
                  </div>
                )
              }

              {selectedModels.length === 0 && (
                <div className="m-auto flex flex-col items-center justify-center text-center">
                  <Settings className="mb-4 h-12 w-12 text-muted-foreground" />
                  <h3 className="mb-2 text-lg font-medium">{t('noConfigured')}</h3>
                  <p className="text-muted-foreground">{t('noConfiguredDesc')}</p>
                </div>
              )}
            </div>
          )}


          {/* Per-provider available models */}
          {selectedProvider && selectedProvider.id !== 'all' && (
            <div className="flex h-full flex-col">
              <h1 className="mb-4 shrink-0 text-lg font-bold">{t('providerModels', { name: selectedProvider.name })}</h1>

              <div className="mb-4 grid shrink-0 grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="api-key-display">API Key</Label>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Input
                        id="api-key-display"
                        type={showApiKey ? 'text' : 'password'}
                        value={apiKey}
                        onChange={onApiKeyChange}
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
                    <Button
                      variant="outline"
                      size="icon"
                      disabled={!apiKey || isLoadingModels}
                      onClick={loadModels}
                    >
                      <RefreshCw className={`h-4 w-4 ${isLoadingModels ? 'animate-spin' : ''}`} />
                    </Button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="model-search">{t('searchModel')}</Label>
                  <div className="relative">
                    <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="model-search"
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
                          setModels(modelList);
                        }}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {isLoadingModels && (
                <div className="flex h-20 shrink-0 items-center justify-center gap-2 text-muted-foreground">
                  <Loader2 className="h-6 w-6 animate-spin" />
                  <span>{t('loading')}</span>
                </div>
              )}

              {!isLoadingModels && models.length > 0 && (
                <div className="grid min-h-0 flex-1 grid-cols-1 content-start gap-3 overflow-y-auto md:grid-cols-2">
                  {models.map((model) => (
                    <div
                      key={model.id}
                      className="flex items-center justify-between rounded-md border px-4 py-3"
                    >
                      <h3 className="truncate text-sm font-medium">{model.id}</h3>
                      <Switch
                        checked={!!modelMap[selectedProvider.id + '_' + model.id]}
                        onCheckedChange={() => handleModelToggle(model)}
                      />
                    </div>
                  ))}
                </div>
              )}

              {!isLoadingModels && models.length === 0 && (
                <div className="m-auto flex flex-col items-center justify-center text-center">
                  <Settings className="mb-4 h-12 w-12 text-muted-foreground" />
                  <h3 className="mb-2 text-lg font-medium">{t('noModels')}</h3>
                  <p className="text-muted-foreground">{t('noModelsDesc')}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>



      {/* Add Provider Dialog */}
      <Dialog open={addProviderOpen} onOpenChange={setAddProviderOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('addProviderTitle')}</DialogTitle>
            <DialogDescription>{t('addProviderDesc')}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="provider">
                {t('providerName')} <span className="text-destructive">*</span>
              </Label>
              <Input
                id="provider"
                value={newProvider.provider}
                onChange={(e) => setNewProvider({ ...newProvider, provider: e.target.value })}
                placeholder={t('providerNamePh')}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="provider-baseUrl">
                Base URL <span className="text-destructive">*</span>
              </Label>
              <Input
                id="provider-baseUrl"
                value={newProvider.baseUrl}
                onChange={(e) => setNewProvider({ ...newProvider, baseUrl: e.target.value })}
                placeholder="https://api.example.com/v1"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="provider-apiKey">
                API Key <span className="text-destructive">*</span>
              </Label>
              <Input
                id="provider-apiKey"
                type="password"
                value={newProvider.apiKey}
                onChange={(e) => setNewProvider({ ...newProvider, apiKey: e.target.value })}
                placeholder="sk-..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddProviderOpen(false)} disabled={isAddingProvider}>
              {t('cancel')}
            </Button>
            <Button onClick={handleAddProvider} disabled={isAddingProvider}>
              {isAddingProvider && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isAddingProvider ? t('adding') : t('add')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Model Dialog */}
      <Dialog open={addModelOpen} onOpenChange={setAddModelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('addModelTitle')}</DialogTitle>
            <DialogDescription>{t('addModelDesc')}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="model-name">
                {t('modelName')} <span className="text-destructive">*</span>
              </Label>
              <Input
                id="model-name"
                value={newModel.name}
                onChange={(e) => setNewModel({ ...newModel, name: e.target.value })}
                placeholder={t('modelNamePh')}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="model-baseUrl">
                Base URL <span className="text-destructive">*</span>
              </Label>
              <Input
                id="model-baseUrl"
                value={newModel.baseUrl}
                onChange={(e) => setNewModel({ ...newModel, baseUrl: e.target.value })}
                placeholder="https://api.example.com/v1"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="model-apiKey">
                API Key <span className="text-destructive">*</span>
              </Label>
              <Input
                id="model-apiKey"
                type="password"
                value={newModel.apiKey}
                onChange={(e) => setNewModel({ ...newModel, apiKey: e.target.value })}
                placeholder="sk-..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddModelOpen(false)} disabled={isAddingModel}>
              {t('cancel')}
            </Button>
            <Button onClick={handleAddModel} disabled={isAddingModel}>
              {isAddingModel && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isAddingModel ? t('adding') : t('add')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

