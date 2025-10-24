"use client"

import { ScrollArea } from "chat-list/components/ui/scroll-area"
import type { PresetConfig } from "./lib/types"
import React, { useMemo } from "react"
import { useTranslation } from "react-i18next"
import { useLocalizedFonts } from "chat-list/utils/i18n-fonts"

interface Heading {
  level: number
  text: string
  index: number
}

interface DocumentPreviewProps {
  title: string;
  headings: Heading[];
  presetConfig: PresetConfig | null;
}

export function DocumentPreview({ title = '', headings, presetConfig }: DocumentPreviewProps) {
  const { t } = useTranslation(['format']);
  const fonts = useLocalizedFonts();

  const fontMap: any = useMemo(() => {
    return fonts.reduce((acc, font) => {
      return {
        ...acc,
        [font.value]: font.family,
      }
    })
  }, [fonts]);

  const getTitleStyle = () => {

    let style = presetConfig.elements.title;

    if (!style || (typeof style === "object" && "alignment" in style)) {
      style = presetConfig.elements.H1;
    }
    const fontFamily = fontMap[style.fontFamily] || style.fontFamily;
    // 构建CSS样式 - 字号单位改为pt
    const cssStyle = {
      fontSize: `${style.fontSize}pt`, // 改为pt单位
      lineHeight: style.lineHeight,
      fontFamily: fontFamily,
      fontWeight: style.fontWeight || "normal",
      color: style.color || "#000000",
      marginTop: `${style.spacingBefore}pt`, // 改为pt单位
      marginBottom: `${style.spacingAfter}pt`, // 改为pt单位
      textAlign: "center",
    }

    return cssStyle
  }
  // 根据配置返回样式
  const getHeadingStyle = (level: number) => {
    if (!presetConfig) {
      return "text-sm text-gray-500"
    }

    const elementKey = `H${level}` as keyof typeof presetConfig.elements
    const style = presetConfig.elements[elementKey]

    if (!style || (typeof style === "object" && "alignment" in style)) {
      return "text-sm text-gray-500"
    }

    const fontFamily = fontMap[style.fontFamily] || style.fontFamily;
    // 构建CSS样式 - 字号单位改为pt
    const cssStyle = {
      fontSize: `${style.fontSize}pt`, // 改为pt单位
      lineHeight: style.lineHeight,
      fontFamily: fontFamily,
      fontWeight: style.fontWeight || "normal",
      color: style.color || "#000000",
      marginTop: `${style.spacingBefore}pt`, // 改为pt单位
      marginBottom: `${style.spacingAfter}pt`, // 改为pt单位
    }

    return cssStyle
  }

  // 在getParagraphStyle函数中，也将单位改为pt
  const getParagraphStyle = () => {
    if (!presetConfig) {
      return "text-sm text-gray-500"
    }

    const style = presetConfig.elements.paragraph

    return {
      fontSize: `${style.fontSize}pt`, // 改为pt单位
      lineHeight: style.lineHeight,
      fontFamily: style.fontFamily,
      fontWeight: style.fontWeight || "normal",
      color: style.color || "#000000",
      marginTop: `${style.spacingBefore}pt`, // 改为pt单位
      marginBottom: `${style.spacingAfter}pt`, // 改为pt单位
      textIndent: style.textIndentUnit == 'char' ? `${style.textIndent || 0}em` : `${style.textIndent || 0}pt`, // 改为pt单位
    }
  }

  return (
    <div className="border rounded-md bg-white overflow-hidden">
      <div className="p-2 bg-gray-50 border-b text-xs font-medium flex items-center justify-between">
        <span>{t('documentPreview')}</span>
        {presetConfig && <span className="text-xs text-gray-500">{presetConfig.name}</span>}
      </div>
      <ScrollArea className="h-[200px]">
        <div className="p-3 space-y-1">
          {presetConfig ? (
            <>
              <div style={getTitleStyle()}> <span className="text-gray-400 mr-1 font-thin font-mono">[T]</span>{title}</div>
              {headings.map((heading) => (
                <div
                  key={heading.index}
                  style={{
                    ...getHeadingStyle(heading.level),
                    paddingLeft: `${(heading.level - 1) * 12}px`,
                  }}
                >
                  <span className="text-gray-400 mr-1 font-thin font-mono">{`[H${heading.level}]`}</span>{heading.text}
                </div>
              ))}

              {/* 示例段落 */}
              <div style={getParagraphStyle()} className="mt-4">
                {t('pargraphSample1')}
              </div>
              <div style={getParagraphStyle()}>
                {t('pargraphSample2')}
              </div>
              {/* <div className="text-xs text-gray-400 mt-4 italic">+ {Math.max(0, 12 - headings.length)} 个其他段落</div> */}
            </>
          ) : (
            <div className="text-center py-8 text-gray-500">
              <p className="text-sm">
                {t('pleaseChooseStyle')}
              </p>
              <p className="text-xs">
                {t('showPreviewAfterSelection')}
              </p>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  )
}
