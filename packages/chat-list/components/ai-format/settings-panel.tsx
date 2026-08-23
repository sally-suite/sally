"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "chat-list/components/ui/card"
import { Button } from "chat-list/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "chat-list/components/ui/select"
import { Slider } from "chat-list/components/ui/slider"
import { Label } from "chat-list/components/ui/label"
import { X, AlignLeft, AlignCenter, AlignRight, Save } from "lucide-react"
import { ConfigService } from "./lib/config-service"
import { useLocalizedFonts, useLocalizedFontSizes } from "chat-list/utils/i18n-fonts"
import type { PresetConfig, TextElementStyle, ElementType } from "./lib/types"
import { toast } from "chat-list/components/ui/use-toast"
import IndentUnitToggle from "./indent-toggle"
import React from "react"
import { useTranslation } from "react-i18next";

// 预设字体颜色面板
const COLOR_PALETTE = [
  "#000000", "#333333", "#4a4a4a", "#666666", "#999999", "#a0aec0",
  "#c0c0c0", "#e6e6e6", "#ffffff", "#7f7f7f",
  "#c00000", "#ff0000", "#e91e63", "#9c27b0", "#7030a0", "#7f00ff",
  "#0070c0", "#2196f3", "#00b0f0", "#00b050", "#4caf50", "#00a000",
  "#ffc000", "#ff7f00", "#ff9800", "#8d6e63", "#795548", "#ffeb3b",
]

interface SettingsPanelProps {
  isOpen: boolean
  onClose: () => void
  presetId: string
  presetName: string
  onSave: (updatedPreset: PresetConfig) => void
}

export function SettingsPanel({ isOpen, onClose, presetId, presetName, onSave }: SettingsPanelProps) {
  const { t } = useTranslation(['format']);
  const [activeElement, setActiveElement] = useState<ElementType>("title")
  const [currentPreset, setCurrentPreset] = useState<PresetConfig | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  // 获取本地化的字体和字号选项
  const localizedFonts = useLocalizedFonts();
  const localizedFontSizes = useLocalizedFontSizes();

  // 加载预设配置
  useEffect(() => {
    if (isOpen && presetId) {
      const configService = ConfigService.getInstance()
      const preset = configService.getPreset(presetId)
      if (preset) {
        setCurrentPreset(preset)
      }
    }
  }, [isOpen, presetId])

  if (!isOpen || !currentPreset) return null

  const elementTabs = [
    { id: "title" as ElementType, label: t('title') },
    { id: "H1" as ElementType, label: "H1" },
    { id: "H2" as ElementType, label: "H2" },
    { id: "H3" as ElementType, label: "H3" },
    { id: "H4" as ElementType, label: "H4" },
    { id: "paragraph" as ElementType, label: "P" },
  ]

  const spacingOptions = [
    { value: "0", label: "0 pt" },
    { value: "4", label: "4 pt" },
    { value: "6", label: "6 pt" },
    { value: "8", label: "8 pt" },
    { value: "10", label: "10 pt" },
    { value: "12", label: "12 pt" },
    { value: "18", label: "18 pt" },
    { value: "24", label: "24 pt" },
    { value: "30", label: "30 pt" },
    { value: "36", label: "36 pt" },
  ]

  const alignmentOptions = [
    { id: "left", icon: AlignLeft, label: t('alignLeft') },
    { id: "center", icon: AlignCenter, label: t('alignCenter') },
    { id: "right", icon: AlignRight, label: t('alignRight') },
  ]

  // 获取当前元素的样式
  const getCurrentElementStyle = (): TextElementStyle => {
    if (activeElement === "image") {
      return {} as TextElementStyle // 图片没有文本样式
    }
    return currentPreset.elements[activeElement]
  }

  // 更新当前元素的样式
  const updateElementStyle = (property: keyof TextElementStyle, value: any) => {
    if (!currentPreset) return

    const updatedPreset = { ...currentPreset }
    if (activeElement === "image") {
      // 处理图片样式
      updatedPreset.elements.image = {
        ...updatedPreset.elements.image,
        [property]: value,
      }
    } else {
      // 处理文本样式
      updatedPreset.elements[activeElement] = {
        ...updatedPreset.elements[activeElement],
        [property]: value,
      }
    }

    setCurrentPreset(updatedPreset)
  }
  const onTextIndentUnitChange = (value: "char" | "pt") => {
    updateElementStyle("textIndentUnit", value)
  }
  const onListStyleChange = (value: any) => {
    if (!currentPreset) return

    const updatedPreset = { ...currentPreset }
    // 处理文本样式
    updatedPreset.elements['list'] = {
      ...updatedPreset.elements['list'],
      ...value,
    }
    console.log(updatedPreset.elements['list'])
    setCurrentPreset(updatedPreset)
  }
  // 保存设置
  const handleSave = async () => {
    if (!currentPreset) return

    setIsLoading(true)
    try {
      const configService = ConfigService.getInstance()
      configService.updatePreset(currentPreset)
      onSave(currentPreset)
      toast({
        title: t('settingsSaved'),
        description: `${currentPreset.name}${t('settingsSavedDesc')}`,
      })
      onClose()
    } catch (error) {
      console.error("Failed to save settings:", error)
      toast({
        title: t('saveFailed'),
        description: t('saveFailedDesc'),
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const currentStyle = getCurrentElementStyle()

  return (
    <div className="fixed inset-0 bg-black/20 z-50 flex items-end">
      <Card className="w-full max-w-[500px] mx-auto mb-0 rounded-t-lg rounded-b-none animate-in slide-in-from-bottom-4 duration-300">
        <CardHeader className="pb-2 px-2 py-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg font-medium px-0">{presetName} - {t('settings')}</CardTitle>
            <Button variant="ghost" size="icon" onClick={onClose}>
              <X className="h-5 w-5" />
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="px-2 max-h-[70vh] overflow-auto">
            {/* 标题和段落部分 */}
            <div className="mb-6">
              <h3 className="text-base font-medium mb-4 ">{t('titleAndParagraph')}</h3>

              {/* 元素类型选择 */}
              <div className="mb-6">
                <div className="flex bg-gray-100 rounded-lg p-1 items-center justify-stretch">
                  {elementTabs.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveElement(tab.id)}
                      className={`flex-1 py-2 px-2 text-sm rounded-md text-center transition-colors whitespace-nowrap overflow-hidden text-ellipsis ${activeElement === tab.id
                        ? "bg-white text-gray-900 shadow-sm"
                        : "text-gray-600 hover:text-gray-900"
                        }`}
                      title={tab.label}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 字体和字号设置 - 新的布局 */}
              <div className="mb-6">
                <Label className="text-sm font-medium mb-3 block">{t('fontAndSize')}</Label>
                <div className="grid grid-cols-2 gap-3">
                  {/* 字体选择 */}
                  <div>
                    <Label className="text-xs text-gray-500 mb-1 block">{t('font')}</Label>
                    <Select
                      value={currentStyle.fontFamily}
                      onValueChange={(value) => updateElementStyle("fontFamily", value)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {localizedFonts.map((font) => (
                          <SelectItem key={font.value} value={font.value}>
                            <span style={{ fontFamily: font.family }}>{font.label}</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* 字号选择 */}
                  <div>
                    <Label className="text-xs text-gray-500 mb-1 block">{t('fontSize')}</Label>
                    <Select
                      value={currentStyle.fontSize.toString()}
                      onValueChange={(value) => updateElementStyle("fontSize", Number.parseFloat(value))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {localizedFontSizes.map((size) => (
                          <SelectItem key={size.value} value={size.value.toString()}>
                            <div className="flex flex-row items-baseline">
                              <span>{size.label}</span>
                              {size.description && <span className="text-xs text-gray-500">{size.description}</span>}
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {/* 字体颜色设置 */}
              <div className="mb-6">
                <Label className="text-sm font-medium mb-3 block">{t('fontColor')}</Label>
                <div className="flex items-start gap-3">
                  {/* 预设颜色面板 */}
                  <div className="grid grid-cols-9 gap-1.5 flex-1">
                    {COLOR_PALETTE.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => updateElementStyle("color", color)}
                        className={`h-6 w-6 rounded-full border border-gray-300 transition-transform ${(currentStyle.color || "#000000").toLowerCase() === color.toLowerCase()
                          ? "ring-2 ring-offset-1 ring-primary scale-110"
                          : "hover:scale-110"
                          }`}
                        style={{ backgroundColor: color }}
                        title={color}
                        aria-label={`${t('fontColor')} ${color}`}
                      />
                    ))}
                  </div>

                  {/* 自定义颜色（系统取色器） */}
                  <label
                    className="relative h-8 w-8 rounded-full border border-gray-300 cursor-pointer overflow-hidden shrink-0"
                    style={{ backgroundColor: currentStyle.color || "#000000" }}
                    title={currentStyle.color || "#000000"}
                  >
                    <input
                      type="color"
                      value={currentStyle.color || "#000000"}
                      onChange={(e) => updateElementStyle("color", e.target.value)}
                      className="absolute inset-0 opacity-0 cursor-pointer"
                      aria-label={`${t('fontColor')} (Custom)`}
                    />
                  </label>
                </div>
                <div className="text-xs text-gray-500 mt-2 font-mono">{currentStyle.color || "#000000"}</div>
              </div>

              {/* 行距设置 */}
              <div className="mb-6">
                <div className="flex justify-between items-center mb-2">
                  <Label className="text-sm font-medium">{t('lineHeight')}</Label>
                  <span className="text-sm text-gray-500">{currentStyle.lineHeight}</span>
                </div>
                <Slider
                  value={[currentStyle.lineHeight]}
                  onValueChange={([value]: any) => updateElementStyle("lineHeight", value)}
                  min={1}
                  max={3}
                  step={0.1}
                  className="w-full"
                />
              </div>

              {/* 对齐设置 */}
              <div className="mb-6">
                <Label className="text-sm font-medium mb-3 block">{t('alignment')}</Label>
                <div className="flex gap-2">
                  {alignmentOptions.map((option) => {
                    const IconComponent = option.icon
                    return (
                      <button
                        key={option.id}
                        onClick={() => updateElementStyle("textAlignment", option.id as "left" | "center" | "right")}
                        className={`flex-1 flex flex-col items-center gap-2 p-3 rounded-lg border transition-colors ${(currentStyle.textAlignment || "left") === option.id
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-gray-200 hover:border-gray-300"
                          }`}
                      >
                        <IconComponent className="h-5 w-5" />
                        <span className="text-xs">{option.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* 首行缩进设置 - 仅段落显示 */}
              {activeElement === "paragraph" && (
                <div className="mb-6">
                  <div className="flex justify-between items-center mb-2">
                    <Label className="text-sm font-medium">{t('firstLineIndent')}</Label>
                    <div className="flex flex-row items-center space-x-1">
                      <span className="text-sm text-gray-500">{currentStyle.textIndent || 0} </span>
                      <IndentUnitToggle value={currentStyle.textIndentUnit} onChange={onTextIndentUnitChange} />
                    </div>
                  </div>
                  <Slider
                    value={[currentStyle.textIndent || 0]}
                    onValueChange={([value]: any) => updateElementStyle("textIndent", value)}
                    min={0}
                    max={48}
                    step={2}
                    className="w-full"
                  />
                </div>
              )}

              {/* 间距设置 */}
              <div className="mb-6">
                <Label className="text-sm font-medium mb-3 block">{t('spacing')}</Label>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs text-gray-500 mb-1 block">{t('spacingBefore')}</Label>
                    <Select
                      value={currentStyle.spacingBefore.toString()}
                      onValueChange={(value) => updateElementStyle("spacingBefore", Number.parseInt(value))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {spacingOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs text-gray-500 mb-1 block">{t('spacingAfter')}</Label>
                    <Select
                      value={currentStyle.spacingAfter.toString()}
                      onValueChange={(value) => updateElementStyle("spacingAfter", Number.parseInt(value))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {spacingOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </div>
            {/* <div className="mb-6">
              <h3 className="text-base font-medium mb-4 border-b-2 border-gray-200 pb-2">列表</h3>
              <ListStyle value={currentPreset.elements.list} onChange={onListStyleChange} />
            </div> */}

            {/* 图片部分 */}
            {/* <div className="mb-6">
              <h3 className="text-base font-medium mb-4 border-b-2 border-gray-200 pb-2">{t('image')}</h3>
              <div className="space-y-3">
                <Label className="text-sm font-medium">{t('alignment')}</Label>
                <div className="flex gap-2">
                  {alignmentOptions.map((option) => {
                    const IconComponent = option.icon
                    return (
                      <button
                        key={option.id}
                        onClick={() => {
                          const updatedPreset = { ...currentPreset }
                          updatedPreset.elements.image.alignment = option.id as "left" | "center" | "right"
                          setCurrentPreset(updatedPreset)
                        }}
                        className={`flex-1 flex flex-col items-center gap-2 p-3 rounded-lg border transition-colors ${currentPreset.elements.image.alignment === option.id
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-gray-200 hover:border-gray-300"
                          }`}
                      >
                        <IconComponent className="h-5 w-5" />
                        <span className="text-xs">{option.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div> */}
          </div>

          {/* 底部按钮 */}
          <div className="p-4 border-t bg-gray-50 flex justify-between gap-3">
            <Button variant="outline" onClick={onClose} className="flex-1">
              {t('cancel')}
            </Button>
            <Button onClick={handleSave} className="flex-1 bg-green-600 hover:bg-green-700" disabled={isLoading}>
              {isLoading ? (
                t('saving')
              ) : (
                <>
                  <Save className="w-4 h-4 mr-2" />
                  {t('saveSettings')}
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
