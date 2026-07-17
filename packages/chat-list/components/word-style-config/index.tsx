"use client"

import React from "react"

import { useState } from "react"
import Button from "chat-list/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "chat-list/components/ui/dialog"
import { Input } from "chat-list/components/ui/input"
import { Label } from "chat-list/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "chat-list/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "chat-list/components/ui/tabs"
import { ScrollArea } from "chat-list/components/ui/scroll-area"
import { Settings, Download } from "lucide-react"
import { cn } from "chat-list/lib/utils"
import { NumberingPreset, WordStyleConfig, NumberingScheme, HeadingStyle, ParagraphStyle, NumberingConfig, NumberingStyle, PageConfig } from "chat-list/types/word-style"
import { TableStyleSelector } from "./TableSelector"
import { TABLE_PRESETS } from "chat-list/types/table-styles"
import { getFontOptions, getFontSizes } from 'chat-list/utils/i18n-fonts'
import { useTranslation } from 'react-i18next'
import { numberingPresets, defaultConfig, headingLevelNames, getStyleConfig } from 'chat-list/config/word-style'
import LanguageSelector from './language-selector'
import Loading from "../loading"

export function WordStyleConfigDialog({
  loading,
  initConfig,
  onExport,
  disabled,
  triggerLabel,
  triggerVariant = 'default'
}: {
  loading: boolean;
  initConfig: WordStyleConfig
  onExport: (config: WordStyleConfig) => void
  disabled?: boolean
  triggerLabel?: string;
  triggerVariant?: 'default' | 'outline';
}) {
  const { t, i18n } = useTranslation(['mark', 'paper', 'base'])
  const [open, setOpen] = useState(false)
  const [config, setConfig] = useState<WordStyleConfig>(initConfig || getStyleConfig(i18n.resolvedLanguage || 'en-US'))
  // const [selectedScheme, setSelectedScheme] = useState<NumberingScheme>(config.numbering.scheme || "chinese-standard")
  const [isCustomNumbering, setIsCustomNumbering] = useState(config.numbering.scheme === 'custom')
  const [lang, setLang] = useState(i18n.resolvedLanguage || 'en-US');
  const updateHeadingStyle = (level: keyof WordStyleConfig["headings"], field: keyof HeadingStyle, value: any) => {
    setConfig((prev) => ({
      ...prev,
      headings: {
        ...prev.headings,
        [level]: {
          ...prev.headings[level],
          [field]: value,
        },
      },
    }))
  }

  const updateParagraphStyle = (field: keyof ParagraphStyle, value: any) => {
    setConfig((prev) => ({
      ...prev,
      paragraph: {
        ...prev.paragraph,
        [field]: value,
      },
    }))
  }

  const updateNumberingStyle = (level: keyof NumberingConfig, field: keyof NumberingStyle, value: any) => {
    if (!isCustomNumbering) {
      setIsCustomNumbering(true)
      // setSelectedScheme("custom")
    }
    setConfig((prev) => ({
      ...prev,
      numbering: {
        scheme: 'custom',
        config: {
          ...prev.numbering.config,
          [level]: {
            ...prev.numbering.config[level],
            [field]: value,
          },
        }

      },
    }))
  }

  const updatePageConfig = (field: keyof PageConfig, value: number) => {
    setConfig((prev) => ({
      ...prev,
      page: {
        ...prev.page,
        [field]: value,
      },
    }))
  }

  const updateTableConfig = (theme: string, config: any) => {
    setConfig((prev) => ({
      ...prev,
      table: {
        theme,
        config
      },
    }))
  }

  const handleExport = async () => {
    await onExport(config)
    setOpen(false)
  }

  const resetToDefault = () => {
    const config = getStyleConfig(lang || 'en-US')
    console.log(config)
    setConfig(config)
  }

  const exportConfig = () => {
    const dataStr = JSON.stringify(config, null, 2)
    const dataUri = "data:application/json;charset=utf-8," + encodeURIComponent(dataStr)
    const exportFileDefaultName = "word-style-config.json"
    const linkElement = document.createElement("a")
    linkElement.setAttribute("href", dataUri)
    linkElement.setAttribute("download", exportFileDefaultName)
    linkElement.click()
  }

  const importConfig = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      const reader = new FileReader()
      reader.onload = (e) => {
        try {
          const imported = JSON.parse(e.target?.result as string)
          setConfig(imported)
        } catch (error) {
          console.error("Invalid config file", error)
        }
      }
      reader.readAsText(file)
    }
  }

  const applyNumberingPreset = (scheme: NumberingScheme) => {
    // setSelectedScheme(scheme)
    if (scheme === "custom") {
      setIsCustomNumbering(true)
      return
    }
    setIsCustomNumbering(false)
    const preset = numberingPresets.find((p) => p.scheme === scheme)
    if (preset) {
      setConfig((prev) => ({
        ...prev,
        numbering: {
          scheme,
          config: preset.config,
        }
      }))
    }
  }
  const renderNumberingPresets = (lang: string) => {

    let list = numberingPresets.filter(p => p.lang == lang);
    if (lang !== 'en-US') {
      const enList = numberingPresets.filter(p => p.lang == 'en-US');
      list = list.concat(enList);
    }
    const noneList = numberingPresets.filter(p => p.scheme == 'none');
    list = noneList.concat(list);
    const selectedScheme = config.numbering.scheme;
    return list.map((preset) => {

      return (
        <div
          key={preset.scheme}
          className={`relative p-4 border-2 rounded-lg cursor-pointer transition-all ${selectedScheme === preset.scheme && !isCustomNumbering
            ? "border-primary bg-primary/5 shadow-md"
            : "border-border hover:border-primary/50 hover:shadow-sm"
            }`}
          onClick={() => applyNumberingPreset(preset.scheme)}
        >
          <div className="absolute top-3 left-3">
            <div
              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${selectedScheme === preset.scheme && !isCustomNumbering
                ? "border-primary bg-primary"
                : "border-muted-foreground/30"
                }`}
            >
              {selectedScheme === preset.scheme && !isCustomNumbering && (
                <div className="w-2.5 h-2.5 rounded-full bg-white" />
              )}
            </div>
          </div>

          <div className="mt-4 mb-3 flex justify-center">
            <div className="relative">
              <div className="py-3 space-y-2 text-xs">
                {preset.preview.map((item, index) => (
                  <div
                    key={index}
                    className={cn("text-muted-foreground/70")}
                    style={{ paddingLeft: `${index}em` }}
                  >
                    {item.example}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="text-center">
            <h4 className="font-medium text-sm">{preset.name}</h4>
          </div>
        </div>
      )
    })
  }

  const fontOptions = getFontOptions(lang);
  const fontSizeOptions = getFontSizes(lang);
  const selectedScheme = config.numbering.scheme;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size={'sm'} variant={triggerVariant} className="space-x-2 px-4" disabled={loading || disabled}>
          {
            loading && (
              <Loading />
            )
          }
          <span>
            {triggerLabel || t("paper:convert", "Convert")}
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[90vh] p-2 py-4 md:p-4">
        <DialogHeader className="relative h-8 flex flex-row items-center justify-between">
          <DialogTitle>{t("title", "Word Export Style Configuration")}</DialogTitle>
        </DialogHeader>
        <ScrollArea className="h-[60vh]">
          <Tabs defaultValue="headings" className="w-full">
            <div className="sticky top-0 bg-white z-10 ">
              <TabsList className="h-auto grid w-full grid-cols-[repeat(auto-fit,minmax(80px,1fr))] ">
                <TabsTrigger value="headings">{t("tab_headings", "Headings")}</TabsTrigger>
                <TabsTrigger value="paragraph">{t("tab_paragraph", "Paragraph")}</TabsTrigger>
                <TabsTrigger value="numbering">{t("tab_numbering", "Numbering")}</TabsTrigger>
                <TabsTrigger value="table">{t("tab_table", "Table")}</TabsTrigger>
                {/* <TabsTrigger value="page">{t("tab_page", "Page")}</TabsTrigger> */}
              </TabsList>
            </div>
            <TabsContent value="headings" className="space-y-4 mt-4">
              <LanguageSelector className="mr-10" defaultValue={lang} onLanguageChange={setLang} />
              {(["h1", "h2", "h3", "h4", "h5", "h6"] as const).map((level) => (
                <div key={level} className="space-y-3 p-4 border rounded-lg">
                  <h3 className="font-semibold text-lg">{headingLevelNames[level]}</h3>
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-2">
                    <div className="flex-1 space-y-2">
                      <Label>{t("font_size", "Font Size")}</Label>
                      <Select
                        value={config.headings[level].fontSize}
                        onValueChange={(value) => updateHeadingStyle(level, "fontSize", value)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {fontSizeOptions.map((option) => (
                            <SelectItem key={option.value} value={option.value + ""}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex-1 space-y-2">
                      <Label>{t("font_family", "Font")}</Label>
                      <Select
                        value={config.headings[level].fontFamily}
                        onValueChange={(value) => updateHeadingStyle(level, "fontFamily", value)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {fontOptions.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex-1 space-y-2">
                      <Label>{t("alignment", "Alignment")}</Label>
                      <Select
                        value={config.headings[level].alignment}
                        onValueChange={(value) => updateHeadingStyle(level, "alignment", value)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="start">{t("align_left", "Left")}</SelectItem>
                          <SelectItem value="center">{t("align_center", "Center")}</SelectItem>
                          <SelectItem value="end">{t("align_right", "Right")}</SelectItem>
                          <SelectItem value="both">{t("align_justify", "Justify")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex-1 space-y-2">
                      <Label>{t("space_before", "Space Before (pt)")}</Label>
                      <Input
                        type="number"
                        value={config.headings[level].spaceBefore}
                        onChange={(e) => updateHeadingStyle(level, "spaceBefore", Number(e.target.value))}
                      />
                    </div>

                    <div className="flex-1 space-y-2">
                      <Label>{t("space_after", "Space After (pt)")}</Label>
                      <Input
                        type="number"
                        value={config.headings[level].spaceAfter}
                        onChange={(e) => updateHeadingStyle(level, "spaceAfter", Number(e.target.value))}
                      />
                    </div>

                    <div className="flex-1 space-y-2">
                      <Label>{t("line_spacing", "Line Spacing")}</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={config.headings[level].lineSpacing}
                        onChange={(e) => updateHeadingStyle(level, "lineSpacing", Number(e.target.value))}
                      />
                    </div>

                    <div className="flex items-center pb-2">
                      <label className="flex items-center space-x-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.headings[level].bold}
                          onChange={(e) => updateHeadingStyle(level, "bold", e.target.checked)}
                          className="rounded"
                        />
                        <span className="text-sm">{t("bold", "Bold")}</span>
                      </label>
                    </div>
                  </div>
                </div>
              ))}
            </TabsContent>

            <TabsContent value="paragraph" className="space-y-4 mt-4">
              <LanguageSelector className="mr-10" defaultValue={lang} onLanguageChange={setLang} />

              <div className="space-y-4 p-4 border rounded-lg">
                <h3 className="font-semibold text-lg">{t("paragraph_style", "Body Paragraph Style")}</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t("font_size", "Font Size")} (pt)</Label>
                    <Select
                      value={config.paragraph.fontSize + ""}
                      onValueChange={(value) => updateParagraphStyle("fontSize", Number(value))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {fontSizeOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value + ""}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>{t("font_family", "Font")}</Label>
                    <Select
                      value={config.paragraph.fontFamily}
                      onValueChange={(value) => updateParagraphStyle("fontFamily", value)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {fontOptions.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>{t("font_color", "Color")}</Label>
                    <Input
                      type="color"
                      value={config.paragraph.color}
                      onChange={(e) => updateParagraphStyle("color", e.target.value)}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>{t("alignment", "Alignment")}</Label>
                    <Select
                      value={config.paragraph.alignment}
                      onValueChange={(value) => updateParagraphStyle("alignment", value)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="start">{t("align_left", "Left")}</SelectItem>
                        <SelectItem value="center">{t("align_center", "Center")}</SelectItem>
                        <SelectItem value="end">{t("align_right", "Right")}</SelectItem>
                        <SelectItem value="both">{t("align_justify", "Justify")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>{t("space_before", "Space Before (pt)")}</Label>
                    <Input
                      type="number"
                      value={config.paragraph.spaceBefore}
                      onChange={(e) => updateParagraphStyle("spaceBefore", Number(e.target.value))}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>{t("space_after", "Space After (pt)")}</Label>
                    <Input
                      type="number"
                      value={config.paragraph.spaceAfter}
                      onChange={(e) => updateParagraphStyle("spaceAfter", Number(e.target.value))}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>{t("line_spacing", "Line Spacing")}</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={config.paragraph.lineSpacing}
                      onChange={(e) => updateParagraphStyle("lineSpacing", Number(e.target.value))}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>{t("first_line_indent", "First Line Indent (pt)")}</Label>
                    <Input
                      type="number"
                      value={config.paragraph.firstLineIndent}
                      onChange={(e) => updateParagraphStyle("firstLineIndent", Number(e.target.value))}
                    />
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="numbering" className="space-y-6 mt-4">
              <LanguageSelector className="mr-10" defaultValue={lang} onLanguageChange={setLang} />

              <div className="space-y-4">
                <h3 className="font-semibold text-lg">{t("select_numbering_scheme", "Select Numbering Scheme")}</h3>

                <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
                  {renderNumberingPresets(lang)}
                  <div
                    className={`relative p-4 border-2 rounded-lg cursor-pointer transition-all ${selectedScheme === "custom"
                      ? "border-primary bg-primary/5 shadow-md"
                      : "border-border hover:border-primary/50 hover:shadow-sm"
                      }`}
                    onClick={() => applyNumberingPreset("custom")}
                  >
                    <div className="absolute top-3 left-3">
                      <div
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${selectedScheme === "custom"
                          ? "border-primary bg-primary"
                          : "border-muted-foreground/30"
                          }`}
                      >
                        {selectedScheme === "custom" && <div className="w-2.5 h-2.5 rounded-full bg-white" />}
                      </div>
                    </div>

                    <div className="mt-4 mb-3 flex justify-center">
                      <div className="relative"></div>
                    </div>

                    <div className="text-center">
                      <h4 className="font-medium text-sm">{t("custom", "Custom")}</h4>
                    </div>
                  </div>
                </div>
              </div>

              {isCustomNumbering && (
                <div className="space-y-4 mt-6">
                  <div className="flex items-center justify-between p-4 bg-primary/10 border border-primary/20 rounded-lg">
                    <p className="text-sm font-medium">{t("custom_mode_tip", "Custom Mode: Configure numbering for each heading level")}</p>
                  </div>

                  {(["h1", "h2", "h3", "h4", "h5", "h6"] as const).map((level) => (
                    <div key={level} className="space-y-4 p-4 border rounded-lg">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-lg">{headingLevelNames[level]}</h3>
                        <label className="flex items-center space-x-2">
                          <input
                            type="checkbox"
                            checked={config.numbering.config[level].enabled}
                            onChange={(e) => updateNumberingStyle(level, "enabled", e.target.checked)}
                            className="rounded"
                          />
                          <span>{t("enable_numbering", "Enable Numbering")}</span>
                        </label>
                      </div>

                      {config.numbering.config[level].enabled && (
                        <div className="grid grid-cols-3 gap-4">
                          <div className="space-y-2">
                            <Label>{t("number_format", "Number Format")}</Label>
                            <Select
                              value={config.numbering.config[level].format}
                              onValueChange={(value) => updateNumberingStyle(level, "format", value)}
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="decimal">{t("arabic_number", "Arabic (1, 2, 3)")}</SelectItem>
                                <SelectItem value="chinese">{t("chinese_number", "Chinese (一, 二, 三)")}</SelectItem>
                                <SelectItem value="lowerLetter">{t("lower_letter", "Lowercase Letter (a, b, c)")}</SelectItem>
                                <SelectItem value="upperLetter">{t("upper_letter", "Uppercase Letter (A, B, C)")}</SelectItem>
                                <SelectItem value="lowerRoman">{t("lower_roman", "Lower Roman (i, ii, iii)")}</SelectItem>
                                <SelectItem value="upperRoman">{t("upper_roman", "Upper Roman (I, II, III)")}</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-2">
                            <Label>{t("prefix", "Prefix")}</Label>
                            <Input
                              value={config.numbering.config[level].prefix}
                              onChange={(e) => updateNumberingStyle(level, "prefix", e.target.value)}
                              placeholder={t("example_prefix", "e.g. Chapter")}
                            />
                          </div>

                          <div className="space-y-2">
                            <Label>{t("suffix", "Suffix")}</Label>
                            <Input
                              value={config.numbering.config[level].suffix}
                              onChange={(e) => updateNumberingStyle(level, "suffix", e.target.value)}
                              placeholder={t("example_suffix", "e.g. Section, .")}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="table" className="space-y-6 mt-4">
              <div className="space-y-4">
                <h3 className="font-semibold text-lg">{t("select_table_style", "Select Table Style")}</h3>
                <TableStyleSelector
                  value={config?.table?.theme}
                  onChange={(key: string, cfg: any) => updateTableConfig(key, cfg)}
                />
              </div>
            </TabsContent>

            {/* <TabsContent value="page" className="space-y-4 mt-4">
              <div className="space-y-4 p-4 border rounded-lg">
                <h3 className="font-semibold text-lg">{t("page_setup", "Page Settings")}</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t("page_width", "Page Width (mm)")}</Label>
                    <Input
                      type="number"
                      value={config.page.width}
                      onChange={(e) => updatePageConfig("width", Number(e.target.value))}
                    />
                    <p className="text-xs text-muted-foreground">{t("page_width_hint", "A4: 210mm, Letter: 215.9mm")}</p>
                  </div>

                  <div className="space-y-2">
                    <Label>{t("page_height", "Page Height (mm)")}</Label>
                    <Input
                      type="number"
                      value={config.page.height}
                      onChange={(e) => updatePageConfig("height", Number(e.target.value))}
                    />
                    <p className="text-xs text-muted-foreground">{t("page_height_hint", "A4: 297mm, Letter: 279.4mm")}</p>
                  </div>

                  <div className="space-y-2">
                    <Label>{t("margin_top", "Top Margin (mm)")}</Label>
                    <Input
                      type="number"
                      value={config.page.marginTop}
                      onChange={(e) => updatePageConfig("marginTop", Number(e.target.value))}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>{t("margin_bottom", "Bottom Margin (mm)")}</Label>
                    <Input
                      type="number"
                      value={config.page.marginBottom}
                      onChange={(e) => updatePageConfig("marginBottom", Number(e.target.value))}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>{t("margin_left", "Left Margin (mm)")}</Label>
                    <Input
                      type="number"
                      value={config.page.marginLeft}
                      onChange={(e) => updatePageConfig("marginLeft", Number(e.target.value))}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>{t("margin_right", "Right Margin (mm)")}</Label>
                    <Input
                      type="number"
                      value={config.page.marginRight}
                      onChange={(e) => updatePageConfig("marginRight", Number(e.target.value))}
                    />
                  </div>
                </div>
              </div>
            </TabsContent> */}

          </Tabs>
        </ScrollArea>

        <DialogFooter className="flex justify-between items-center">
          <div className="flex gap-2">
            <Button variant="outline" onClick={resetToDefault}>
              {t("reset_default", "Reset to Default")}
            </Button>
            <Button
              onClick={handleExport}
              loading={loading}
              icon={Download}
              className="px-4"
            >
              {t("export_word", "Export Word")}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default WordStyleConfigDialog;