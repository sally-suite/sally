import type { PresetConfig, TextElementStyle, ImageElementStyle, DocumentData } from "./types"
import docApi from '@api/doc'
import { analyzeDocumentTitles, parseTitle, parseXmlToTitles } from "./util";
import { extractCodeFromMd } from "chat-list/utils";
import { TABLE_PRESETS } from "chat-list/types/table-styles";

export class WordApiService {

  // 应用文本样式到Word文档
  public static async applyTextStyle(elementType: string, style: TextElementStyle): Promise<boolean> {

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

    try {
      // 应用文本样式
      // await this.applyTextStyle("H1", preset.elements.H1)
      // await this.applyTextStyle("H2", preset.elements.H2)
      // await this.applyTextStyle("H3", preset.elements.H3)
      // await this.applyTextStyle("H4", preset.elements.H4)
      // await this.applyTextStyle("paragraph", preset.elements.paragraph)

      // 先应用正文段落样式，再应用标题/Heading 样式（标题最后设置，确保覆盖正文样式；与 Word 版顺序一致）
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
        textAlignment: paragraph.textAlignment ?? 'left',
        skipEmptyParagraphs: true, // 是否跳过空段落
        skipTables: true, // 是否跳过表格
      })

      // documentData.title 可能为空（分析失败 / parseTitle 未解析到）：
      // setTitleStyle 对空文本不会做任何操作，这里直接跳过调用更清晰。
      const titleItems: any[] = [];
      if (documentData.title && String(documentData.title).trim()) {
        const style = preset.elements.title as TextElementStyle
        titleItems.push({
          text: documentData.title,
          level: 0,
          fontSize: style.fontSize,
          lineSpacing: style.lineHeight,
          fontFamily: style.fontFamily,
          spacingBefore: style.spacingBefore,
          spacingAfter: style.spacingAfter,
          fontWeight: style.fontWeight,
          color: style.color,
          textAlignment: style.textAlignment ?? 'center',
        })
      }

      for (const header of documentData.headings) {
        // 标题文字为空时跳过，避免误匹配
        if (!header || !header.text || !String(header.text).trim()) continue;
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
          color: style.color,
          textAlignment: style.textAlignment
        })
      }

      // 批量设置标题样式：一次文档遍历处理所有标题（含编号保护——已是目标标题样式时
      // 跳过样式赋值以保留自动编号）；当前平台 docApi 不支持时回退到逐个设置。
      if (titleItems.length > 0 && typeof (docApi as any).setTitlesStyle === 'function') {
        const titleResults = await (docApi as any).setTitlesStyle(titleItems)
        const failed = (titleResults || []).filter((r: any) => !r.success || r.matchCount === 0)
        if (failed.length > 0) {
          console.warn('[ai-format] 批量设置标题部分未匹配:', failed.map((r: any) => r.text))
        }
      } else {
        // 兜底：逐个设置（setTitleStyle 自身也带编号保护）
        for (const item of titleItems) {
          const { text, level, ...style } = item
          await docApi.setTitleStyle(text, style)
        }
      }

      // const listStyle: any = preset.elements.list || {
      //   levelFormat: {
      //     0: {
      //       numberFormat: {
      //         format: 'arabic',
      //         // template: "%1.",
      //         suffix: '.'
      //       }
      //     },      // 第一级：1, 2, 3...
      //     1: {
      //       numberFormat: {
      //         format: 'lowerLetter',
      //         suffix: '.'
      //       }
      //     }, // 第二级：a, b, c...
      //     2: { bulletFormat: 'bullet' }       // 第三级：项目符号
      //   }
      // }
      // await docApi.setListStyle({
      //   fontSize: paragraph.fontSize,
      //   lineSpacing: paragraph.lineHeight,
      //   lineSpacingUnit: 'lines',
      //   fontFamily: paragraph.fontFamily,
      //   spacingBefore: paragraph.spacingBefore,
      //   spacingAfter: paragraph.spacingAfter,
      //   spacingUnit: 'points',
      //   fontWeight: paragraph.fontWeight,
      //   color: paragraph.color,
      //   textAlignment: 'left',
      //   skipEmptyParagraphs: true, // 是否跳过空段落
      //   leftIndent: paragraph.textIndent,
      //   leftIndentUnit: paragraph.textIndentUnit == 'pt' ? "points" : 'characters',
      //   ...listStyle
      // })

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
    console.log('[applyTableStyle] 入口，theme =', theme, '，可用样式键 =', Object.keys(TABLE_PRESETS));
    try {
      // @ts-ignore
      const config = TABLE_PRESETS[theme] || TABLE_PRESETS.THREE_LINE
      console.log('[applyTableStyle] 命中配置 =', theme, '，config =', JSON.stringify(config));
      await docApi.setTableStyle({ theme, config })
      console.log('[applyTableStyle] docApi.setTableStyle 返回成功');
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
    await analyzeDocumentTitles(selectedText, headLevel, (done, result) => {
      const content = extractCodeFromMd(result.content);
      const title = parseTitle(content);
      console.log("title", title);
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
