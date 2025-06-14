"use client"

import { useState, useEffect } from "react"
import { Button } from "chat-list/components/ui/button"
import { Card } from "chat-list/components/ui/card"
import { Check } from "lucide-react"
import { StylePresets } from "./style-presets"
import { SettingsPanel } from "./settings-panel"
import docApi from '@api/doc'
import React from "react"
import { analyzeDocumentTitles, parseXmlToTitles } from "./lib/util"
import { extractCodeFromMd } from "chat-list/utils"
import { DocumentPreview } from "./document-preview"

// 模拟从Word获取的文档数据
const mockDocumentData = {
    headings: [
        { level: 1, text: "项目报告", index: 0 },
        { level: 2, text: "项目背景", index: 1 },
        { level: 2, text: "研究方法", index: 2 },
        { level: 3, text: "数据收集", index: 3 },
        { level: 3, text: "数据分析", index: 4 },
        { level: 2, text: "研究结果", index: 5 },
        { level: 2, text: "结论", index: 6 },
    ]
}

const presetNames = {
    academic: "学术论文",
    business: "商务报告",
    government: "公文样式",
    modern: "现代简约",
}

export default function WordTypographyPlugin() {
    const [documentData, setDocumentData] = useState(mockDocumentData)
    const [documentTitles, setDocumentTitles] = useState('');
    const [isAnalyzing, setIsAnalyzing] = useState(false)
    const [isApplying, setIsApplying] = useState(false)
    const [activePreset, setActivePreset] = useState("academic")
    const [step, setStep] = useState(1)
    const [autoDetectEnabled, setAutoDetectEnabled] = useState(false)

    // 设置面板相关状态
    const [settingsPanelOpen, setSettingsPanelOpen] = useState(false)
    const [selectedPresetForSettings, setSelectedPresetForSettings] = useState("")

    // 模拟从Word文档获取数据
    useEffect(() => {
        // 实际应用中，这里会调用Word JS API获取文档结构
        // Office.context.document.getSelectedDataAsync...
    }, [])
    const getContent = async () => {
        try {
            let selectedText = await docApi.getSelectedText();
            if (!selectedText) {
                selectedText = await docApi.getDocumentContent();
            }
            return selectedText;
        } catch (error) {
            console.error("获取文档内容失败:", error);
            return "";
        }
    }

    // 模拟分析文档结构
    const analyzeDocument = async () => {
        setIsAnalyzing(true)
        const content = await getContent();
        if (!content) {
            console.error("文档内容为空，无法进行分析")
            setIsAnalyzing(false)
            return
        }
        await analyzeDocumentTitles(content, (done, result) => {
            const content = extractCodeFromMd(result.content);
            const titles = parseXmlToTitles(content);
            console.log(titles)
            setDocumentData({
                headings: titles,
            });
        })

        // 模拟API调用延迟
        // await new Promise((resolve) => setTimeout(resolve, 800))
        setIsAnalyzing(false)
        setStep(2)
    }

    // 模拟应用样式到文档
    const applyStyles = async () => {
        setIsApplying(true)
        // 模拟API调用延迟
        await new Promise((resolve) => setTimeout(resolve, 1200))
        setIsApplying(false)
        setStep(3)
    }

    // 自动分析文档
    useEffect(() => {
        if (autoDetectEnabled) {
            analyzeDocument()
        }
    }, [autoDetectEnabled])

    // 处理设置按钮点击
    const handleSettingsClick = (presetId: string) => {
        setSelectedPresetForSettings(presetId)
        setSettingsPanelOpen(true)
    }

    // 关闭设置面板
    const closeSettingsPanel = () => {
        setSettingsPanelOpen(false)
        setSelectedPresetForSettings("")
    }

    return (
        <div className="flex flex-col h-screen max-w-[400px] bg-white relative">
            {/* 主要内容区 */}
            <div className="flex-1 overflow-auto p-3 space-y-4">
                {/* 步骤1：文档分析 */}
                <div className={`${step > 1 ? "opacity-60" : ""}`}>
                    <div className="flex items-center mb-2">
                        <div className="w-6 h-6 rounded-full bg-primary text-white flex items-center justify-center text-xs mr-2">
                            1
                        </div>
                        <h2 className="font-medium">文档分析</h2>
                        {step > 1 && <Check className="w-4 h-4 ml-auto text-green-500" />}
                    </div>

                    <Card className="p-3">
                        {step === 1 ? (
                            <div className="space-y-3">
                                <p className="text-sm">点击分析按钮，AI将自动识别文档中的标题层级和段落结构</p>
                                <Button onClick={analyzeDocument} disabled={isAnalyzing} className="w-full">
                                    {isAnalyzing ? "分析中..." : "开始分析"}
                                </Button>
                            </div>
                        ) : (
                            <div className="text-sm">
                                <p>已识别 {documentData.headings.length} 个标题</p>
                            </div>
                        )}
                    </Card>
                    <DocumentPreview className="mt-3" headings={documentData.headings} preset={activePreset} />
                </div>

                {/* 步骤2：选择样式 */}
                {step >= 2 && (
                    <div className={`${step > 2 ? "opacity-60" : ""}`}>
                        <div className="flex items-center mb-2">
                            <div className="w-6 h-6 rounded-full bg-primary text-white flex items-center justify-center text-xs mr-2">
                                2
                            </div>
                            <h2 className="font-medium">选择样式</h2>
                            {step > 2 && <Check className="w-4 h-4 ml-auto text-green-500" />}
                        </div>

                        <Card className="p-3">
                            <StylePresets
                                activePreset={activePreset}
                                setActivePreset={setActivePreset}
                                onSettingsClick={handleSettingsClick}
                            />

                            <div className="mt-3 flex justify-between">
                                <Button variant="outline" size="sm" onClick={() => setStep(1)}>
                                    返回
                                </Button>
                                <Button size="sm" onClick={applyStyles} disabled={isApplying}>
                                    {isApplying ? "应用中..." : "应用样式"}
                                </Button>
                            </div>
                        </Card>
                    </div>
                )}

                {/* 步骤3：完成 */}
                {step >= 3 && (
                    <div>
                        <div className="flex items-center mb-2">
                            <div className="w-6 h-6 rounded-full bg-green-500 text-white flex items-center justify-center text-xs mr-2">
                                <Check className="w-4 h-4" />
                            </div>
                            <h2 className="font-medium">排版完成</h2>
                        </div>

                        <Card className="p-3">
                            <div className="text-center py-2">
                                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-green-100 text-green-500 mb-2">
                                    <Check className="w-6 h-6" />
                                </div>
                                <p className="font-medium">排版已应用到文档</p>
                                <p className="text-sm text-gray-500 mt-1">您可以继续编辑文档内容</p>
                            </div>

                            <div className="mt-3 flex justify-center">
                                <Button variant="outline" size="sm" onClick={() => setStep(2)}>
                                    调整样式
                                </Button>
                            </div>
                        </Card>
                    </div>
                )}
            </div>

            {/* 设置面板 */}
            <SettingsPanel
                isOpen={settingsPanelOpen}
                onClose={closeSettingsPanel}
                presetId={selectedPresetForSettings}
                presetName={presetNames[selectedPresetForSettings as keyof typeof presetNames] || ""}
            />
        </div>
    )
}
