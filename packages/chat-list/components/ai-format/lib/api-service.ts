import type { PresetConfig, TextElementStyle, ImageElementStyle, DocumentData } from "./types"
import docApi from '@api/doc'
import { analyzeDocumentTitles, parseTitle, parseXmlToTitles } from "./util";
import { extractCodeFromMd } from "chat-list/utils";
import { TABLE_PRESETS } from "chat-list/types/table-styles";

export class WordApiService {
  // 检查Word API是否可用
  public static isWordApiAvailable(): boolean {
    return (
      typeof window !== "undefined" &&
      window.Office !== undefined &&
      window.Office.context !== undefined &&
      window.Office.context.document !== undefined
    )
  }

  // 应用文本样式到Word文档
  public static async applyTextStyle(elementType: string, style: TextElementStyle): Promise<boolean> {
    if (!this.isWordApiAvailable()) {
      console.error("Word API is not available")
      return false
    }

    try {
      // 获取Word应用程序上下文
      await Word.run(async (context) => {
        let selection

        // 根据元素类型选择不同的内容
        switch (elementType) {
          case "H1":
          case "H2":
          case "H3":
          case "H4":
            // 查找所有指定级别的标题
            const level = Number.parseInt(elementType.substring(1))
            selection = context.document.body.paragraphs.getByHeadingLevel(level)
            break
          case "paragraph":
            // 获取所有非标题段落
            selection = context.document.body.paragraphs
            // 这里需要过滤掉标题段落，实际实现可能更复杂
            break
          default:
            console.error(`Unknown element type: ${elementType}`)
            return
        }

        // 应用字体样式
        selection.font.size = style.fontSize
        selection.font.name = style.fontFamily
        if (style.color) {
          selection.font.color = style.color
        }
        if (style.fontWeight) {
          selection.font.bold = style.fontWeight === "bold" || style.fontWeight === "600" || style.fontWeight === "700"
        }

        // 应用段落样式
        selection.lineSpacing = style.lineHeight * 100 // Word API使用百分比表示行距
        selection.beforeParagraphSpacing = style.spacingBefore
        selection.afterParagraphSpacing = style.spacingAfter

        // 应用首行缩进（仅段落）
        if (elementType === "paragraph" && style.textIndent !== undefined) {
          selection.firstLineIndent = style.textIndent
        }

        // 同步更改到文档
        await context.sync()
      })

      return true
    } catch (error) {
      console.error("Error applying text style:", error)
      return false
    }
  }

  // 应用整个预设配置到Word文档
  public static async applyPresetConfig(documentData: DocumentData, preset: PresetConfig): Promise<boolean> {
    if (!this.isWordApiAvailable()) {
      console.error("Word API is not available")
      return false
    }

    try {
      const paragraph = preset.elements.paragraph;
      await docApi.setParagraphStyle({
        fontSize: paragraph.fontSize,
        lineSpacing: paragraph.lineHeight,
        lineSpacingUnit: 'lines',
        fontFamily: paragraph.fontFamily,
        spacingBefore: paragraph.spacingBefore,
        spacingAfter: paragraph.spacingAfter,
        spacingUnit: 'points',
        fontWeight: paragraph.fontWeight,
        color: paragraph.color,
        firstLineIndent: paragraph.textIndent,
        firstLineIndentUnit: paragraph.textIndentUnit == 'pt' ? "points" : 'characters',
        textAlignment: 'left',
        skipEmptyParagraphs: true, // 是否跳过空段落
        skipTables: true, // 是否跳过表格
      })

      console.log('set paragraph style')

      // 性能优化：文档大标题 + 各级小标题合并为一次批量调用（一次 Word.run），
      // 避免每个标题单独起一个 Word 会话导致往返次数随标题数线性增长
      const titleItems = [];
      const titleStyle = preset.elements.title as TextElementStyle
      if (documentData.title && documentData.title.trim()) {
        titleItems.push({
          text: documentData.title,
          level: 0,
          fontSize: titleStyle.fontSize,
          lineSpacing: titleStyle.lineHeight,
          fontFamily: titleStyle.fontFamily,
          spacingBefore: titleStyle.spacingBefore,
          spacingAfter: titleStyle.spacingAfter,
          fontWeight: titleStyle.fontWeight,
          color: titleStyle.color,
          textAlignment: 'center',
        })
      }
      for (const header of documentData.headings) {
        const style = (preset.elements as any)[`H${header.level}`] as TextElementStyle
        titleItems.push({
          text: header.text,
          level: header.level,
          fontSize: style.fontSize,
          lineSpacing: style.lineHeight,
          fontFamily: style.fontFamily,
          spacingBefore: style.spacingBefore,
          spacingAfter: style.spacingAfter,
          fontWeight: style.fontWeight,
          color: style.color
        })
      }

      if (titleItems.length > 0 && typeof (docApi as any).setTitlesStyle === 'function') {
        const titleResults = await (docApi as any).setTitlesStyle(titleItems)
        const failed = (titleResults || []).filter((r: any) => !r.success || r.matchCount === 0)
        if (failed.length > 0) {
          console.warn('[ai-format] 批量设置标题部分未匹配:', failed.map((r: any) => r.text))
        }
      } else {
        // 兜底：当前平台 docApi 不支持 setTitlesStyle 时，回退到逐个设置
        for (const item of titleItems) {
          const { text, level, ...style } = item
          await docApi.setTitleStyle(text, style)
        }
      }
      console.log('set title style')

      const listStyle: any = preset.elements.list || {
        levelFormat: {
          0: {
            numberFormat: {
              format: 'arabic',
              // template: "%1.",
              suffix: '.'
            }
          },      // 第一级：1, 2, 3...
          1: {
            numberFormat: {
              format: 'lowerLetter',
              suffix: '.'
            }
          }, // 第二级：a, b, c...
          2: { bulletFormat: 'bullet' }       // 第三级：项目符号
        }
      }
      await docApi.setListStyle({
        fontSize: paragraph.fontSize,
        lineSpacing: paragraph.lineHeight,
        lineSpacingUnit: 'lines',
        fontFamily: paragraph.fontFamily,
        spacingBefore: paragraph.spacingBefore,
        spacingAfter: paragraph.spacingAfter,
        spacingUnit: 'points',
        fontWeight: paragraph.fontWeight,
        color: paragraph.color,
        textAlignment: 'left',
        skipEmptyParagraphs: true, // 是否跳过空段落
        leftIndent: paragraph.textIndent,
        leftIndentUnit: paragraph.textIndentUnit == 'pt' ? "points" : 'characters',
        ...listStyle
      })

      return true
    } catch (error) {
      console.error("Error applying preset config:", error)
      return false
    }
  }
  public static async applyListStyle(documentData: DocumentData, preset: PresetConfig): Promise<boolean> {
    try {
      const paragraph = preset.elements.paragraph;
      const listStyle: any = preset.elements.list || {
        levelFormat: {
          0: {
            numberFormat: {
              format: 'arabic',
              // template: "%1.",
              suffix: '.'
            }
          },      // 第一级：1, 2, 3...
          1: {
            numberFormat: {
              format: 'lowerLetter',
              suffix: '.'
            }
          }, // 第二级：a, b, c...
          2: { bulletFormat: 'bullet' }       // 第三级：项目符号
        }
      }
      await docApi.setListStyle({
        fontSize: paragraph.fontSize,
        lineSpacing: paragraph.lineHeight,
        lineSpacingUnit: 'lines',
        fontFamily: paragraph.fontFamily,
        spacingBefore: paragraph.spacingBefore,
        spacingAfter: paragraph.spacingAfter,
        spacingUnit: 'points',
        fontWeight: paragraph.fontWeight,
        color: paragraph.color,
        textAlignment: 'left',
        skipEmptyParagraphs: true, // 是否跳过空段落
        leftIndent: paragraph.textIndent,
        leftIndentUnit: paragraph.textIndentUnit == 'pt' ? "points" : 'characters',
        ...listStyle
      })

      return true
    } catch (error) {
      console.error("Error applying preset config:", error)
      return false
    }
  }
  public static async applyImageStyle(itemStyle: ImageElementStyle): Promise<boolean> {
    try {
      // 应用图片样式
      await docApi.setImageStyle(itemStyle)
      return true
    } catch (error) {
      console.error("Error applying preset config:", error)
      return false
    }
  }
  // 应用内置表格样式到文档中的所有表格
  public static async applyTableStyle(theme: string): Promise<boolean> {
    try {
      // @ts-ignore
      const config = TABLE_PRESETS[theme] || TABLE_PRESETS.THREE_LINE
      await docApi.setTableStyle({ theme, config })
      return true
    } catch (error) {
      console.error("Error applying table style:", error)
      return false
    }
  }
  public static async analyzeDocument(headLevel: number, callback: any): Promise<any> {
    // 快路径：文档已用内置标题样式排版，直接复用其结构，避免走大模型分析
    try {
      const structure = await docApi.getDocumentStructure?.();
      if (structure && structure.headings && structure.headings.length > 0) {
        if (callback) {
          callback({
            title: structure.title,
            headings: structure.headings,
          });
        }
        return;
      }
    } catch (e) {
      console.warn("read existing document structure failed, fallback to LLM:", e);
    }

    let selectedText = await docApi.getSelectedText();
    if (!selectedText) {
      selectedText = await docApi.getDocumentContent();
    }
    if (!selectedText) {
      if (callback) {
        callback({
          title: '',
          headings: [],
        });
      }
      return;
    }
    await analyzeDocumentTitles(selectedText, headLevel, (done, result) => {
      const content = extractCodeFromMd(result.content);
      const title = parseTitle(content);
      const titles = parseXmlToTitles(content);
      if (callback) {
        callback({
          title,
          headings: titles,
        });
      }
    })
  }
}
