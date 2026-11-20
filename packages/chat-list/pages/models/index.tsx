import React, { useState, useEffect, useMemo, useCallback } from "react"
import { Plus, Trash2, Settings, Loader2, Eye, EyeOff, Search, X, RefreshCw } from "lucide-react"
import { Button } from "chat-list/components/ui/button"
import { Card, CardContent } from "chat-list/components/ui/card"
import { Input } from "chat-list/components/ui/input"
import { Label } from "chat-list/components/ui/label"
import { Switch } from "chat-list/components/ui/switch"
import { Providers, Provider, Model } from 'chat-list/constants/llm-model'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "chat-list/components/ui/dialog"
import toast from "chat-list/components/ui/use-toast"
import api from "@api/index"
import { debounce } from 'chat-list/utils'
import Header from 'chat-list/components/header';
import { useNavigate } from 'react-router-dom';

export default function ModelsPage(props: { hideBack?: boolean }) {
    const { hideBack } = props;
    const navigate = useNavigate();
    const [displayBack] = useState(!hideBack);
    const [providers, setProviders] = useState<Provider[]>(Providers)
    const [models, setModels] = useState<Model[]>([])
    const [modelList, setModelList] = useState<Model[]>([]);
    const [selectedModels, setSelectedModels] = useState<Model[]>([])
    const [selectedProviderId, setSelectedProviderId] = useState<string>("")
    const [apiKey, setApiKey] = useState('')
    const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
    const [newProvider, setNewProvider] = useState({
        provider: "",
        baseUrl: "",
        apiKey: "",
    })

    // Loading states
    const [isLoading, setIsLoading] = useState(true);
    const [isLoadingModels, setIsLoadingModels] = useState(false);
    const [isAdding, setIsAdding] = useState(false)
    const [deletingId, setDeletingId] = useState<string | null>("none")

    const [searchQuery, setSearchQuery] = useState("")
    const [showApiKey, setShowApiKey] = useState(false)

    const selectedProvider = useMemo(() => {
        return providers.find((p) => p.id === selectedProviderId)
    }, [providers, selectedProviderId]);
    const modelMap = useMemo(() => {
        return selectedModels.reduce((acc, model) => {
            acc[model.providerId + '_' + model.id] = model;
            return acc;
        }, {} as { [key: string]: Model });
    }, [selectedModels])

    const [isAddModelDialogOpen, setIsAddModelDialogOpen] = useState(false)
    const [newModel, setNewModel] = useState({
        name: "",
        baseUrl: "",
        apiKey: "",
    })
    const [isAddingModel, setIsAddingModel] = useState(false)

    // 加载Providers
    useEffect(() => {
        loadProviders()
    }, [])

    const loadProviders = async () => {
        try {
            setIsLoading(true)
            const data = await api.getProviders({}, { useLocalScope: true });
            // Providers中排除已经设置apikey的
            const unSetProvider = Providers.filter((item: any) => !data.some((p: any) => p.id === item.id))
            const list = [{
                id: 'all',
                name: 'All',
                baseUrl: '',
                apiKey: '',
            }].concat(data.concat(unSetProvider))
            setProviders(list as Provider[])

            // 如果有providers且没有选中的，默认选中第一个
            if (list.length > 0 && !selectedProviderId) {
                setSelectedProviderId(list[0].id)
            }
        } catch (error) {
            toast.fail("Cannot load provider list, please try again later")
        } finally {
            setIsLoading(false)
        }
    }

    const handleAddProvider = async () => {
        if (!newProvider.provider || !newProvider.baseUrl || !newProvider.apiKey) {
            toast.fail("Please make sure all fields are filled")
            return
        }

        try {
            setIsAdding(true)
            const addedProvider = await api.addProvider({
                id: newProvider.provider,
                name: newProvider.provider,
                provider: newProvider.provider,
                baseUrl: newProvider.baseUrl,
                apiKey: newProvider.apiKey,
            }, { useLocalScope: true })

            setProviders([...providers, addedProvider])
            setNewProvider({ provider: "", baseUrl: "", apiKey: "" })
            setIsAddDialogOpen(false)

            // 如果这是第一个provider，自动选中
            if (providers.length === 0) {
                setSelectedProviderId(addedProvider.id)
            }

            toast.show(`Provider ${addedProvider.name} added successfully`)
        } catch (error) {
            toast.fail("Cannot add provider, please check your network or try again later")
        } finally {
            setIsAdding(false)
        }
    }

    const handleDeleteProvider = async (providerId: string) => {
        try {
            setDeletingId(providerId)
            await api.removeProvider({ id: providerId }, { useLocalScope: true })

            setProviders(providers.filter((p) => p.id !== providerId))
            setModels(models.filter((m) => m.providerId !== providerId))

            // 如果删除的是当前选中的provider，选择其他的
            if (selectedProviderId === providerId) {
                const remainingProviders = providers.filter((p) => p.id !== providerId)
                setSelectedProviderId(remainingProviders[0]?.id || "")
            }

            toast.show("Provider deleted successfully")
        } catch (error) {
            toast.fail("Cannot delete provider, please try again later")
        } finally {
            setDeletingId(null)
        }
    }

    const handleModelToggle = async (model: Model) => {
        if (!selectedProvider) return;
        if (modelMap[selectedProvider.id + '_' + model.id]) {
            setSelectedModels(selectedModels.filter((m) => m.id !== model.id));
            await api.removeAdminModel({
                provider: selectedProvider.id,
                model: model.id,
            }, { useLocalScope: true })
        } else {
            setSelectedModels([...selectedModels, {
                id: model.id,
                name: model.name || model.id,
                providerId: selectedProvider.id,
                enabled: true,
                baseUrl: "",
                apiKey: ""
            }]);
            await api.addAdminModel({
                model: model.id,
                provider: selectedProvider.id,
                baseUrl: selectedProvider.baseUrl,
                apiKey,
            }, { useLocalScope: true })
        }
    }

    const handleDeleteModel = async (model: Model) => {

        setSelectedModels(selectedModels.filter((m) => {
            if (m.id == model.id && m.providerId == model.providerId) {
                return false;
            }
            return true;
        }));
        await api.removeAdminModel({
            provider: model.providerId,
            model: model.id,
        }, { useLocalScope: true })

    }

    const handleAddModel = async () => {
        if (!newModel.name || !newModel.baseUrl || !newModel.apiKey) {
            toast.fail("请确保所有字段都已填写")
            return
        }

        try {
            setIsAddingModel(true)
            const addedModel: Model = {
                id: Date.now().toString(),
                name: newModel.name,
                providerId: selectedProviderId,
                enabled: true,
                baseUrl: newModel.baseUrl,
                apiKey: newModel.apiKey,
            }
            await api.addAdminModel({
                apiKey: newModel.apiKey.trim(),
                baseUrl: newModel.baseUrl.trim(),
                model: newModel.name.trim(),
                provider: 'custom',
                email: 'empty',
            }, { useLocalScope: true });

            setNewModel({ name: "", baseUrl: "", apiKey: "" })
            setIsAddModelDialogOpen(false)

            await loadSelectedModels();

            toast.show(`Model "${addedModel.name}" added successfully`)
        } catch (error) {
            toast.fail("Cannot add model, please try again later")
        } finally {
            setIsAddingModel(false)
        }
    }

    const onApiKeyChange = async (e: any) => {
        setApiKey(e.target.value);

        if (!e.target.value || !selectedProvider) {
            return;
        }

        await api.addProvider({
            id: selectedProviderId,
            name: selectedProvider.name,
            baseUrl: selectedProvider.baseUrl,
            apiKey: e.target.value,
        }, { useLocalScope: true })
        selectedProvider.apiKey = e.target.value;
        loadModels();
    }

    const onSelectProvider = (providerId: string) => {
        console.log(providerId)
        setSelectedProviderId(providerId);
        //获取apikey
        const selectedProvider = providers.find((p) => p.id === providerId);
        console.log(selectedProvider)
        if (selectedProvider && selectedProvider.apiKey) {
            setApiKey(selectedProvider.apiKey);
        } else {
            setApiKey("");
        }

    }

    const search = useCallback(debounce(async (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        if (value) {
            const list = modelList.filter((item: any) => {
                return item.id && item.id.toLowerCase().includes(value.toLowerCase());
            })
            setModels(list);
        } else {
            setModels(modelList);
        }

    }, 600), [modelList]);

    const onSearchQueryChange = (e: any) => {
        setSearchQuery(e.target.value);
        search(e);
    }

    const loadModels = async () => {
        try {
            setIsLoadingModels(true)
            setModels([])
            setModelList([])
            const models = await api.getProviderModels({ providerId: selectedProviderId, apiKey: apiKey }, { useLocalScope: true });
            setModels(models)
            setModelList(models)
        } catch (error) {
            toast.fail("Cannot load model list, please try again later")
        } finally {
            setIsLoadingModels(false)
        }
    }

    const loadSelectedModels = async () => {
        const models = await api.getAdminModels({}, { useLocalScope: true });
        console.log(models)
        const list = models.map((model) => {
            return {
                id: model.model,
                name: model.model,
                providerId: model.provider,
                enabled: model.enabled,
                baseUrl: model.baseUrl,
                apiKey: model.apiKey,
            }
        })
        setSelectedModels(list)
    }

    useEffect(() => {
        if (selectedProviderId) {
            loadModels()
        }
    }, [selectedProviderId])

    useEffect(() => {
        loadSelectedModels();
    }, [])

    const onBack = () => {
        navigate(-1);
    };

    if (isLoading) {
        return (
            <div className="flex flex-col w-full h-screen">
                <Header title="Models" onBack={displayBack ? onBack : undefined} />
                <div className="flex h-full items-center justify-center">
                    <div className="flex items-center gap-2">
                        <Loader2 className="h-6 w-6 animate-spin" />
                        <span>Loading...</span>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className="flex flex-col w-full h-screen">
            {/* <Header title="Models" onBack={displayBack ? onBack : undefined} /> */}
            <div className="flex flex-1 bg-background overflow-hidden">
                {/* Left Sidebar - Providers */}
                <div className="w-80 border-r bg-muted/30 p-4 pt-6 flex flex-col">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-lg px-2 font-semibold">Providers</h2>
                        <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                            <DialogTrigger asChild>
                                <Button size="sm" variant="outline">
                                    <Plus className="h-4 w-4" /> Add Provider
                                </Button>
                            </DialogTrigger>
                            <DialogContent>
                                <DialogHeader>
                                    <DialogTitle>Add New Provider</DialogTitle>
                                    <DialogDescription>Configure a new AI model provider</DialogDescription>
                                </DialogHeader>
                                <div className="grid gap-4 py-4">
                                    <div className="grid gap-2">
                                        <Label htmlFor="provider">Provider Name</Label>
                                        <Input
                                            id="provider"
                                            value={newProvider.provider}
                                            onChange={(e) => setNewProvider({ ...newProvider, provider: e.target.value })}
                                            placeholder="e.g., OpenAI"
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label htmlFor="baseUrl">Base URL</Label>
                                        <Input
                                            id="baseUrl"
                                            value={newProvider.baseUrl}
                                            onChange={(e) => setNewProvider({ ...newProvider, baseUrl: e.target.value })}
                                            placeholder="https://api.example.com/v1"
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label htmlFor="apiKey">API Key</Label>
                                        <Input
                                            id="apiKey"
                                            type="password"
                                            value={newProvider.apiKey}
                                            onChange={(e) => setNewProvider({ ...newProvider, apiKey: e.target.value })}
                                            placeholder="sk-..."
                                        />
                                    </div>
                                </div>
                                <DialogFooter>
                                    <Button variant="outline" onClick={() => setIsAddDialogOpen(false)} disabled={isAdding}>
                                        Cancel
                                    </Button>
                                    <Button onClick={handleAddProvider} disabled={isAdding}>
                                        {isAdding && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                        {isAdding ? "Adding..." : "Add Provider"}
                                    </Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    </div>

                    <div className="space-y-2 flex-1 overflow-auto p-2">
                        {providers.length === 0 ? (
                            <Card>
                                <CardContent className="p-4 text-center text-muted-foreground">
                                    <Settings className="h-8 w-8 mx-auto mb-2" />
                                    <p className="text-sm">No providers configured</p>
                                </CardContent>
                            </Card>
                        ) : (
                            providers.map((provider) => (
                                <Card
                                    key={provider.id}
                                    className={`cursor-pointer transition-colors hover:bg-accent ${selectedProviderId === provider.id ? "ring-2 ring-primary" : ""
                                        }`}
                                    onClick={onSelectProvider.bind(null, provider.id)}
                                >
                                    <CardContent className="p-3">
                                        <div className="flex items-center justify-between">
                                            <div className="flex-1 overflow-hidden">
                                                <h3 className="font-medium">{provider.name}</h3>
                                                <p className="text-sm text-muted-foreground truncate">{provider.baseUrl}</p>
                                            </div>
                                            {
                                                provider.id !== 'all' && (
                                                    <Button
                                                        size="sm"
                                                        variant="ghost"
                                                        className="h-8 w-8 text-destructive hover:text-destructive"
                                                        disabled={deletingId === provider.id}
                                                        onClick={(e) => {
                                                            e.stopPropagation()
                                                            handleDeleteProvider(provider.id)
                                                        }}
                                                    >
                                                        {deletingId === provider.id ? (
                                                            <Loader2 className="h-4 w-4 animate-spin" />
                                                        ) : (
                                                            <Trash2 className="h-4 w-4 shrink-0" />
                                                        )}
                                                    </Button>
                                                )
                                            }

                                        </div>
                                    </CardContent>
                                </Card>
                            ))
                        )}
                    </div>
                </div>

                {/* Right Content - Models */}
                <div className="flex-1 p-6 flex flex-col overflow-auto">
                    {selectedProvider && selectedProvider.id == 'all' && (
                        <div className="h-full flex flex-col">
                            <div className="mb-6 flex items-center justify-between">
                                <div>
                                    <h1 className="text-lg font-bold">{selectedProvider.name} Models</h1>
                                </div>
                                <Dialog open={isAddModelDialogOpen} onOpenChange={setIsAddModelDialogOpen}>
                                    <DialogTrigger asChild>
                                        <Button size="sm" variant="outline">
                                            <Plus className="h-4 w-4" /> Add Model
                                        </Button>
                                    </DialogTrigger>
                                    <DialogContent>
                                        <DialogHeader>
                                            <DialogTitle>Add New Model</DialogTitle>
                                            <DialogDescription>Add a new model to {selectedProvider.name}</DialogDescription>
                                        </DialogHeader>
                                        <div className="grid gap-4 py-4">
                                            <div className="grid gap-2">
                                                <Label htmlFor="model-name">Model Name</Label>
                                                <Input
                                                    id="model-name"
                                                    value={newModel.name}
                                                    onChange={(e) => setNewModel({ ...newModel, name: e.target.value })}
                                                    placeholder="e.g., gpt-4o"
                                                />
                                            </div>
                                            <div className="grid gap-2">
                                                <Label htmlFor="model-baseUrl">Base URL</Label>
                                                <Input
                                                    id="model-baseUrl"
                                                    value={newModel.baseUrl}
                                                    onChange={(e) => setNewModel({ ...newModel, baseUrl: e.target.value })}
                                                    placeholder="https://api.example.com/v1"
                                                />
                                            </div>
                                            <div className="grid gap-2">
                                                <Label htmlFor="model-apiKey">API Key</Label>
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
                                            <Button variant="outline" onClick={() => setIsAddModelDialogOpen(false)} disabled={isAddingModel}>
                                                Cancel
                                            </Button>
                                            <Button onClick={handleAddModel} disabled={isAddingModel}>
                                                {isAddingModel && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                                {isAddingModel ? "Adding..." : "Add Model"}
                                            </Button>
                                        </DialogFooter>
                                    </DialogContent>
                                </Dialog>
                            </div>
                            {
                                isLoadingModels && (
                                    <div className="flex items-center gap-2 justify-center h-20">
                                        <Loader2 className="h-6 w-6 animate-spin" />
                                        <span>Loading...</span>
                                    </div>
                                )
                            }

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 overflow-auto">
                                {!isLoadingModels && selectedModels.length > 0 && (
                                    selectedModels.map((model) => (
                                        <Card key={model.id}>
                                            <CardContent className="p-4">
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-3">
                                                        <h3 className="font-medium">{model.name || model.id}</h3>
                                                    </div>

                                                    <div className="flex items-center gap-4">
                                                        <Button
                                                            size="sm"
                                                            variant="ghost"
                                                            className="h-8 w-8 text-destructive hover:text-destructive"
                                                            onClick={(e) => {
                                                                e.stopPropagation()
                                                                handleDeleteModel(model)
                                                            }}
                                                        >
                                                            <Trash2 className="h-4 w-4 shrink-0" />
                                                        </Button>
                                                    </div>
                                                </div>
                                            </CardContent>
                                        </Card>
                                    ))
                                )}
                            </div>
                            {
                                (!isLoadingModels && selectedModels.length == 0) && (
                                    <Card>
                                        <CardContent className="p-8 text-center">
                                            <Settings className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                                            <h3 className="text-lg font-medium mb-2">No Models Available</h3>
                                            <p className="text-muted-foreground">This provider doesn{"'"}t have any models configured yet.</p>
                                        </CardContent>
                                    </Card>
                                )
                            }
                        </div>
                    )}
                    {selectedProvider && selectedProvider.id != 'all' && (
                        <div className="h-full flex flex-col">
                            <div className="mb-6 flex items-center justify-between">
                                <h1 className="text-lg font-bold">{selectedProvider.name} Models</h1>

                                <Dialog open={isAddModelDialogOpen} onOpenChange={setIsAddModelDialogOpen}>
                                    <DialogTrigger asChild>
                                        <Button size="sm" className="h-8 w-8" variant="outline">
                                            <Plus className="h-4 w-4" />
                                        </Button>
                                    </DialogTrigger>
                                    <DialogContent>
                                        <DialogHeader>
                                            <DialogTitle>Add New Model</DialogTitle>
                                            <DialogDescription>Add a new model to {selectedProvider.name}</DialogDescription>
                                        </DialogHeader>
                                        <div className="grid gap-4 py-4">
                                            <div className="grid gap-2">
                                                <Label htmlFor="model-name">Model Name</Label>
                                                <Input
                                                    id="model-name"
                                                    value={newModel.name}
                                                    onChange={(e) => setNewModel({ ...newModel, name: e.target.value })}
                                                    placeholder="e.g., gpt-4o"
                                                />
                                            </div>
                                            <div className="grid gap-2">
                                                <Label htmlFor="model-baseUrl">Base URL</Label>
                                                <Input
                                                    id="model-baseUrl"
                                                    value={newModel.baseUrl}
                                                    onChange={(e) => setNewModel({ ...newModel, baseUrl: e.target.value })}
                                                    placeholder="https://api.example.com/v1"
                                                />
                                            </div>
                                            <div className="grid gap-2">
                                                <Label htmlFor="model-apiKey">API Key</Label>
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
                                            <Button variant="outline" onClick={() => setIsAddModelDialogOpen(false)} disabled={isAddingModel}>
                                                Cancel
                                            </Button>
                                            <Button onClick={handleAddModel} disabled={isAddingModel}>
                                                {isAddingModel && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                                {isAddingModel ? "Adding..." : "Add Model"}
                                            </Button>
                                        </DialogFooter>
                                    </DialogContent>
                                </Dialog>
                            </div>

                            {selectedProvider && (
                                <div className="mb-6 space-y-4">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {/* API Key Display */}
                                        <div className="space-y-2">
                                            <Label htmlFor="api-key-display">API Key</Label>
                                            <div className="flex items-center gap-2">
                                                <div className="relative flex-1">
                                                    <Input
                                                        id="api-key-display"
                                                        type={showApiKey ? "text" : "password"}
                                                        value={apiKey}
                                                        onChange={onApiKeyChange}
                                                        className="pr-10"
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
                                                    disabled={!apiKey || isLoading}
                                                    onClick={loadModels}
                                                >
                                                    <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                                                </Button>
                                            </div>


                                        </div>

                                        {/* Search Box */}
                                        <div className="space-y-2">
                                            <Label htmlFor="model-search">Search Models</Label>
                                            <div className="relative">
                                                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                                                <Input
                                                    id="model-search"
                                                    placeholder="Search models..."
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
                                                        onClick={() => setSearchQuery("")}
                                                    >
                                                        <X className="h-4 w-4" />
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Search Results Info */}
                                    {searchQuery && (
                                        <div className="text-sm text-muted-foreground px-1">
                                            {models.length > 0
                                                ? `Found ${models.length} model${models.length === 1 ? "" : "s"} matching "${searchQuery}"`
                                                : `No models found matching "${searchQuery}"`}
                                        </div>
                                    )}
                                </div>
                            )}
                            {
                                isLoadingModels && (
                                    <div className="flex items-center gap-2 justify-center h-20">
                                        <Loader2 className="h-6 w-6 animate-spin" />
                                        <span>Loading...</span>
                                    </div>
                                )
                            }

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 overflow-auto">
                                {!isLoadingModels && models.length > 0 && (
                                    models.map((model) => (
                                        <Card key={model.id}>
                                            <CardContent className="p-4">
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-3">
                                                        <h3 className="font-medium">{model.name || model.id}</h3>
                                                    </div>

                                                    <div className="flex items-center gap-4">
                                                        <Switch
                                                            id={`enabled-${model.id}`}
                                                            checked={!!modelMap[selectedProvider.id + '_' + model.id]}
                                                            onCheckedChange={() => handleModelToggle(model)}
                                                        />
                                                    </div>
                                                </div>
                                            </CardContent>
                                        </Card>
                                    ))
                                )}
                            </div>
                            {
                                (!isLoadingModels && models.length == 0) && (
                                    <Card>
                                        <CardContent className="p-8 text-center">
                                            <Settings className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                                            <h3 className="text-lg font-medium mb-2">No Models Available</h3>
                                            <p className="text-muted-foreground">This provider doesn{"'"}t have any models configured yet.</p>
                                        </CardContent>
                                    </Card>
                                )
                            }
                        </div>
                    )}
                    {!selectedProvider && (
                        <div className="flex items-center justify-center h-full">
                            <Card className="w-96">
                                <CardContent className="p-8 text-center">
                                    <Settings className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                                    <h3 className="text-lg font-medium mb-2">Select a Provider</h3>
                                    <p className="text-muted-foreground">
                                        Choose a provider from the left sidebar to view and manage its models.
                                    </p>
                                </CardContent>
                            </Card>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
