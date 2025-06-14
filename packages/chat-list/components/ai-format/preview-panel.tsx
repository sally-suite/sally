"use client"

import { Card, CardContent, CardHeader, CardTitle } from "chat-list/components/ui/card"
import { ScrollArea } from "chat-list/components/ui/scroll-area"
import React from "react"
import { useTranslation } from "react-i18next";

interface HeadingInfo {
  level: number
  text: string
  originalLine: string
  lineNumber: number
}

interface StyleSettings {
  fontFamily: string
  fontSize: number
  fontWeight: string
  color: string
  marginTop: number
  marginBottom: number
  textIndent: number
  lineHeight: number
}

interface TypographyConfig {
  [key: string]: StyleSettings
}

interface PreviewPanelProps {
  inputText: string
  headings: HeadingInfo[]
  config: TypographyConfig
}

export function PreviewPanel({ inputText, headings, config }: PreviewPanelProps) {
  const { t } = useTranslation(['format']);
  const generateStyledContent = () => {
    if (!inputText) return null

    const lines = inputText.split("\n")
    const styledLines = lines.map((line, index) => {
      const trimmedLine = line.trim()
      if (!trimmedLine) return <br key={index} />

      // 检查是否是标题
      const heading = headings.find((h) => h.lineNumber === index + 1)
      if (heading) {
        const headingConfig = config[`h${heading.level}`]
        if (headingConfig) {
          const style = {
            fontFamily: headingConfig.fontFamily,
            fontSize: `${headingConfig.fontSize}px`,
            fontWeight: headingConfig.fontWeight,
            color: headingConfig.color,
            marginTop: `${headingConfig.marginTop}px`,
            marginBottom: `${headingConfig.marginBottom}px`,
            textIndent: `${headingConfig.textIndent}px`,
            lineHeight: headingConfig.lineHeight,
          }

          return (
            <div key={index} style={style}>
              {heading.text}
            </div>
          )
        }
      }

      // 普通段落
      const paragraphConfig = config.paragraph
      if (paragraphConfig) {
        const style = {
          fontFamily: paragraphConfig.fontFamily,
          fontSize: `${paragraphConfig.fontSize}px`,
          fontWeight: paragraphConfig.fontWeight,
          color: paragraphConfig.color,
          marginTop: `${paragraphConfig.marginTop}px`,
          marginBottom: `${paragraphConfig.marginBottom}px`,
          textIndent: `${paragraphConfig.textIndent}px`,
          lineHeight: paragraphConfig.lineHeight,
        }

        return (
          <p key={index} style={style}>
            {trimmedLine}
          </p>
        )
      }

      return <p key={index}>{trimmedLine}</p>
    })

    return styledLines
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* 原文 */}
      <Card>
        <CardHeader>
          <CardTitle>{t('originalText')}</CardTitle>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[600px]">
            <pre className="whitespace-pre-wrap text-sm font-mono text-gray-700">
              {inputText || t('pleaseInputText')}
            </pre>
          </ScrollArea>
        </CardContent>
      </Card>

      {/* 预览效果 */}
      <Card>
        <CardHeader>
          <CardTitle>{t('typographyPreview')}</CardTitle>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[600px]">
            <div className="prose max-w-none">{generateStyledContent()}</div>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  )
}
