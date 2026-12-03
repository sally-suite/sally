"use client"

import { useState, useEffect } from "react"
import { Button } from "chat-list/components/ui/button"
import { Card } from "chat-list/components/ui/card"
import { Check } from "lucide-react"
import { StylePresets } from "./style-presets"
import { SettingsPanel } from "./settings-panel"
import { DocumentPreview } from "./document-preview"
import { ConfigService } from "./lib/config-service"
import { fetchRemotePresets } from "./lib/remote-presets"
import type { DocumentData, PresetConfig } from "./lib/types"
import { toast } from "chat-list/components/ui/use-toast"
import React from "react"
import { WordApiService } from "./lib/api-service";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select"
import { useTranslation } from "react-i18next";
import { useAlert } from "../ui/use-alert"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs"
// import ListStyle from './list-style'
import ImageStyle from './image-style'
import TableStyle from './table-style'

const mockDocumentData: any = {
    title: "My Document",
    headings: [],
    paragraphCount: 12,
}

export default function WordTypographyPlugin() {
    const { t } = useTranslation(['format']);
    const [documentData, setDocumentData] = useState<DocumentData>(mockDocumentData)
    const [isAnalyzing, setIsAnalyzing] = useState(false)
    const [isApplying, setIsApplying] = useState(false)
    const [activePreset, setActivePreset] = useState("academic")
    const [step, setStep] = useState(1)
    const [presets, setPresets] = useState<PresetConfig[]>([])
    const [isRemotePresets, setIsRemotePresets] = useState(false)
    const alert = useAlert();
    const [settingsPanelOpen, setSettingsPanelOpen] = useState(false)
    const [selectedPresetForSettings, setSelectedPresetForSettings] = useState("")
    const [headLevel, setHeadLevel] = useState(4);
    useEffect(() => {
        const configService = ConfigService.getInstance()
        setPresets(configService.getAllPresets())
        let cancelled = false
        fetchRemotePresets().then((remotePresets) => {
            if (cancelled || !remotePresets || remotePresets.length === 0) return
            setIsRemotePresets(true)
            configService.setRemotePresets(remotePresets)
            setPresets(configService.getAllPresets())
            if (!remotePresets.some((p) => p.id === activePreset)) {
                setActivePreset(remotePresets[0].id)
            }
        }).catch(() => { /* keep built-in defaults */ })
        return () => { cancelled = true }
    }, [])

    const [isWordApiAvailable, setIsWordApiAvailable] = useState(false)
    useEffect(() => {
        // setIsWordApiAvailable(WordApiService.isWordApiAvailable())

        setIsWordApiAvailable(true)
    }, [])

    const analyzeDocument = async () => {
        setDocumentData({ title: '', headings: [], paragraphCount: 0 })
        setIsAnalyzing(true)

        try {
            // const data = await WordApiService.analyzeDocument()
            // setDocumentData(data)
            await WordApiService.analyzeDocument(headLevel, (data: DocumentData) => {
                setDocumentData(data)
                const heads = data.headings
                if (!heads || heads.length === 0) {
                    return;
                }
                const maxLevel = Math.max(...heads.map(head => head.level))
                setHeadLevel(maxLevel)
            })
            setStep(2)
        } catch (error) {
            console.error("Failed to analyze document:", error)
            toast({
                title: t('analyzeFailed'),
                description: t('analyzeFailedDesc'),
                variant: "destructive",
            })
        } finally {
            setIsAnalyzing(false)
        }
    }
    const applyStyles = async () => {

        alert.showAlert({
            title: t('applyStyleConfirm'),
            description: (
                <p>
                    {t('applyStyleRemind')}
                </p>
            ),
            confirmText: t('applyStyle'),
            cancelText: t('cancel'),
            onCancel: () => {
                setIsApplying(false)
            },
            onConfirm: async () => {
                setIsApplying(true)
                try {
                    const configService = ConfigService.getInstance()
                    const selectedPreset = configService.getPreset(activePreset)

                    if (!selectedPreset) {
                        throw new Error("Selected preset not found")
                    }

                    await WordApiService.applyPresetConfig(documentData, selectedPreset)

                    setStep(3)
                    toast({
                        title: t('styleApplied'),
                        description: `${selectedPreset.name}${t('styleAppliedDesc')}`,
                    })
                } catch (error) {
                    console.error("Failed to apply styles:", error)
                    toast({
                        title: t('applyFailed'),
                        description: t('applyFailedDesc'),
                        variant: "destructive",
                    })
                } finally {
                    setIsApplying(false)
                }
            }
        })


    }

    const handleSettingsClick = (presetId: string) => {
        if (isRemotePresets) return
        setSelectedPresetForSettings(presetId)
        setSettingsPanelOpen(true)
    }

    const closeSettingsPanel = () => {
        setSettingsPanelOpen(false)
        setSelectedPresetForSettings("")
    }

    const handleSaveSettings = (updatedPreset: PresetConfig) => {
        const configService = ConfigService.getInstance()
        setPresets(configService.getAllPresets())
        if (updatedPreset.id === activePreset) {
            setActivePreset(updatedPreset.id)
        }
    }

    const getPresetName = (presetId: string) => {
        const preset = presets.find((p) => p.id === presetId)
        return preset ? preset.name : ""
    }

    const getCurrentPresetConfig = (): PresetConfig | null => {
        return presets.find((p) => p.id === activePreset) || null
    }

    const handlePresetChange = (presetId: string) => {
        setActivePreset(presetId)
    }
    const reset = () => {
        setStep(1)
        setDocumentData({ title: '', headings: [], paragraphCount: 0 })
    }

    return (
        <div className="flex flex-col max-w-full bg-white dark:bg-card text-gray-900 dark:text-gray-100 relative p-2">
            <Tabs defaultValue="0" className="w-full">
                <TabsList className="flex flex-row w-full ">
                    <TabsTrigger value="0" className="flex-1">
                        {t('titleAndParagraph')}
                    </TabsTrigger>
                    <TabsTrigger value="2" className="flex-1">
                        {t('image')}
                    </TabsTrigger>
                    <TabsTrigger value="3" className="flex-1">
                        {t('table')}
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="0" className="space-y-2">
                    <div className="flex-1 p-3 space-y-4">
                        <div>
                            <div className="flex items-center mb-2">
                                <div className="w-6 h-6 rounded-full bg-primary text-primary-foreground dark:text-white flex items-center justify-center text-xs mr-2">
                                    1
                                </div>
                                <h2 className="font-medium">{t('documentAnalysis')}</h2>
                                {step > 1 && <Check className="w-4 h-4 ml-auto text-green-500" />}
                            </div>

                            <div className="p-0">
                                {step === 1 && (
                                    <div className="space-y-3 text-sm">
                                        <p className="text-sm">{t('clickToAnalyze')}</p>
                                        <Button onClick={analyzeDocument} disabled={isAnalyzing || !isWordApiAvailable} className="w-full">
                                            {isAnalyzing ? t('analyzing') : t('startAnalyze')}
                                        </Button>
                                    </div>
                                )}
                            </div>
                            {
                                documentData.headings && documentData.headings.length > 0 && (
                                    <div className="mt-4">
                                        <DocumentPreview title={documentData.title} headings={documentData.headings} presetConfig={getCurrentPresetConfig()} />
                                    </div>
                                )
                            }
                            {
                                step >= 2 && (
                                    <div className="flex flex-row items-center mt-4 text-sm">
                                        <label className="mr-4 whitespace-nowrap" htmlFor="">{t('headingLevel')}</label>
                                        <Select value={headLevel + ''} onValueChange={(value) => setHeadLevel(Number(value))}>
                                            <SelectTrigger className="w-[100px]">
                                                <SelectValue placeholder="标题层级" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem key={1} value={'1'}>
                                                    1
                                                </SelectItem>
                                                <SelectItem key={2} value={'2'}>
                                                    2
                                                </SelectItem>
                                                <SelectItem key={3} value={'3'}>
                                                    3
                                                </SelectItem>
                                                <SelectItem key={4} value={'4'}>
                                                    4
                                                </SelectItem>
                                                <SelectItem key={5} value={'5'}>
                                                    5
                                                </SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <Button onClick={analyzeDocument} size="sm" disabled={isAnalyzing || !isWordApiAvailable} className="w-full ml-4">
                                            {isAnalyzing ? t('analyzing') : t('reAnalyze')}
                                        </Button>
                                    </div>
                                )
                            }

                        </div>

                        {step >= 2 && (
                            <div>
                                <div className="flex items-center mb-2">
                                    <div className="w-6 h-6 rounded-full bg-primary text-primary-foreground dark:text-white flex items-center justify-center text-xs mr-2">
                                        2
                                    </div>
                                    <h2 className="font-medium">{t('chooseStyle')}</h2>
                                    {step > 2 && <Check className="w-4 h-4 ml-auto text-green-500" />}
                                </div>

                                <Card className="p-3">
                                    <StylePresets
                                        activePreset={activePreset}
                                        setActivePreset={handlePresetChange}
                                        onSettingsClick={handleSettingsClick}
                                        presets={presets}
                                        editable={!isRemotePresets}
                                    />

                                    <div className="mt-3 flex justify-between">
                                        <Button variant="outline" size="sm" onClick={reset}>
                                            {t('return')}
                                        </Button>
                                        <Button size="sm" onClick={applyStyles} disabled={isApplying || !isWordApiAvailable}>
                                            {isApplying ? t('applying') : t('applyStyle')}
                                        </Button>
                                    </div>
                                </Card>
                            </div>
                        )}

                    </div>

                </TabsContent>
                {/* <TabsContent value="1" className="space-y-2">
                    <ListStyle />
                </TabsContent> */}
                <TabsContent value="2" className="space-y-2">
                    <ImageStyle />
                </TabsContent>
                <TabsContent value="3" className="space-y-2">
                    <TableStyle />
                </TabsContent>
            </Tabs>

            <SettingsPanel
                isOpen={settingsPanelOpen}
                onClose={closeSettingsPanel}
                presetId={selectedPresetForSettings}
                presetName={getPresetName(selectedPresetForSettings)}
                onSave={handleSaveSettings}
            />
        </div>
    )
}
