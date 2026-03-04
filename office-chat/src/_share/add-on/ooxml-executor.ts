/// <reference types="office-js" />
/**
 * OOXMLCommandExecutor
 * 执行层：接收 §N 指令，通过 Office JS 直接操作 Word 文档
 *
 * 流程:
 *   1. readDocument()         → 读取当前 OOXML，转成锚点格式给 LLM
 *   2. executeCommands([...]) → LLM 输出指令，按 §N 索引找段落执行
 *
 * 不修改文档结构（不加 ContentControl），操作完成后不留痕迹
 */

import OOXMLConverter from 'chat-list/utils/ooxml-converter';
import { markdownToWordOOXML } from 'chat-list/utils/mark-to-ooxml';
import { WordStyleConfig, HeadingStyle, ParagraphStyle } from 'chat-list/types/word-style';
import { getStyleConfig } from 'chat-list/config/word-style';
import i18n from 'chat-list/locales/i18n';

// ─────────────────────────────────────────────
// 指令类型
// ─────────────────────────────────────────────

import { IDocCommand as ICommand, IDocCommandResult as ICommandResult } from 'chat-list/types/api/doc';

// ─────────────────────────────────────────────
// 样式映射：锚点格式标签 → Word 样式名
// ─────────────────────────────────────────────

const STYLE_TAG_TO_WORD: Record<string, string> = {
    H1: 'Heading 1',
    H2: 'Heading 2',
    H3: 'Heading 3',
    H4: 'Heading 4',
    H5: 'Heading 5',
    H6: 'Heading 6',
    P: 'Normal',
    LB: 'List Bullet',
    LN: 'List Number',
};

// ─────────────────────────────────────────────
// 核心工具
// ─────────────────────────────────────────────

/**
 * §N → 0-based 索引
 * "§3" → 2
 */
function anchorToIndex(anchor: string): number {
    const n = parseInt(anchor.replace('§', ''), 10);
    if (isNaN(n) || n < 1) throw new Error(`Invalid anchor: ${anchor}`);
    return n - 1;
}

/**
 * "§7-R1" → { tableIndex: 6, rowIndex: 1 }
 */
function parseCellAnchor(anchor: string): { tableIndex: number; rowIndex: number } {
    const m = anchor.match(/^§(\d+)-R(\d+)$/);
    if (!m) throw new Error(`Invalid cell anchor: ${anchor}`);
    return {
        tableIndex: parseInt(m[1], 10) - 1,
        rowIndex: parseInt(m[2], 10),
    };
}

// ─────────────────────────────────────────────
// 读取
// ─────────────────────────────────────────────

/**
 * 通过 Office JS API 读取当前文档的段落/标题样式，
 * 构建 WordStyleConfig 供 markdownToWordOOXML 使用。
 * 读取失败时回退到默认配置。
 */
export async function getDocumentStyle(): Promise<WordStyleConfig> {
    const fallback = getStyleConfig(i18n.resolvedLanguage || 'en-US');
    try {
        return await Word.run(async (ctx) => {
            // ── 读取 Normal 段落样式 ──────────────────────────
            const normalStyle = ctx.document.getStyles().getByNameOrNullObject('Normal');
            normalStyle.load(['font/size', 'font/name', 'font/bold', 'font/color',
                'paragraphFormat/alignment', 'paragraphFormat/spaceBeforeParagraph',
                'paragraphFormat/spaceAfterParagraph', 'paragraphFormat/lineSpacing',
                'paragraphFormat/firstLineIndent']);

            // ── 读取 Heading 1–6 样式 ────────────────────────
            const headingStyles = [1, 2, 3, 4, 5, 6].map(n => {
                const s = ctx.document.getStyles().getByNameOrNullObject(`Heading ${n}`);
                s.load(['font/size', 'font/name', 'font/bold',
                    'paragraphFormat/alignment', 'paragraphFormat/spaceBeforeParagraph',
                    'paragraphFormat/spaceAfterParagraph', 'paragraphFormat/lineSpacing']);
                return s;
            });

            // ── 读取页面设置 ─────────────────────────────────
            // pageSetup 在部分 office-js 类型版本中未声明，用 any 绕过类型检查
            const section = ctx.document.sections.getFirst() as any;
            section.load('pageSetup');

            await ctx.sync();

            // 将 Office 对齐枚举映射为 WordStyleConfig alignment
            const mapAlignment = (al: Word.Alignment | string): HeadingStyle['alignment'] => {
                if (al === Word.Alignment.centered || al === 'centered') return 'center';
                if (al === Word.Alignment.right || al === 'right') return 'end';
                if (al === Word.Alignment.justified || al === 'justified') return 'both';
                return 'start';
            };

            // pt → number（Office JS 字号单位是 pt）
            const safeNum = (v: number, def: number) =>
                (v != null && !isNaN(v) && v > 0) ? v : def;

            // ── 段落样式 ────────────────────────────────────
            const pFmt = normalStyle.paragraphFormat;
            const pFontSize = safeNum(normalStyle.font?.size, fallback.paragraph.fontSize as number);
            const paragraph: ParagraphStyle = {
                fontSize: pFontSize,
                fontFamily: normalStyle.font?.name || fallback.paragraph.fontFamily,
                bold: normalStyle.font?.bold ?? false,
                color: normalStyle.font?.color || undefined,
                alignment: pFmt ? mapAlignment(pFmt.alignment) : fallback.paragraph.alignment,
                spaceBefore: pFmt ? safeNum(pFmt.spaceBefore, fallback.paragraph.spaceBefore) : fallback.paragraph.spaceBefore,
                spaceAfter: pFmt ? safeNum(pFmt.spaceAfter, fallback.paragraph.spaceAfter) : fallback.paragraph.spaceAfter,
                // lineSpacing 为绝对 pt 值，转换为倍数（Office 基准行高 ≈ 字号×1.2）
                lineSpacing: pFmt ? safeNum(pFmt.lineSpacing / (pFontSize * 1.2), fallback.paragraph.lineSpacing) : fallback.paragraph.lineSpacing,
                firstLineIndent: pFmt ? safeNum(pFmt.firstLineIndent, fallback.paragraph.firstLineIndent) : fallback.paragraph.firstLineIndent,
            };

            // ── 标题样式 ────────────────────────────────────
            const headingKeys = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;
            const headings: WordStyleConfig['headings'] = {} as any;
            headingKeys.forEach((key, i) => {
                const s = headingStyles[i];
                const fallbackH = fallback.headings[key];
                const fallbackSize = parseFloat(String(fallbackH.fontSize));
                const hFontSize = safeNum(s.font?.size, fallbackSize);
                const hFmt = s.paragraphFormat;
                headings[key] = {
                    fontSize: String(hFontSize),
                    fontFamily: s.font?.name || fallbackH.fontFamily,
                    bold: s.font?.bold ?? true,
                    alignment: hFmt ? mapAlignment(hFmt.alignment) : fallbackH.alignment,
                    spaceBefore: hFmt ? safeNum(hFmt.spaceBefore, fallbackH.spaceBefore) : fallbackH.spaceBefore,
                    spaceAfter: hFmt ? safeNum(hFmt.spaceAfter, fallbackH.spaceAfter) : fallbackH.spaceAfter,
                    lineSpacing: hFmt ? safeNum(hFmt.lineSpacing / (hFontSize * 1.2), fallbackH.lineSpacing) : fallbackH.lineSpacing,
                };
            });

            // ── 页面配置 ─────────────────────────────────────
            // Office JS 页面尺寸单位为 pt，转换为 mm（1 pt ≈ 0.3528 mm）
            const pt2mm = (pt: number) => Math.round(pt * 0.3528 * 10) / 10;
            const ps = section.pageSetup;
            const page: WordStyleConfig['page'] = {
                width: ps ? pt2mm(safeNum(ps.pageWidth, 210 / 0.3528)) : fallback.page.width,
                height: ps ? pt2mm(safeNum(ps.pageHeight, 297 / 0.3528)) : fallback.page.height,
                marginTop: ps ? pt2mm(safeNum(ps.topMargin, 25.4 / 0.3528)) : fallback.page.marginTop,
                marginBottom: ps ? pt2mm(safeNum(ps.bottomMargin, 25.4 / 0.3528)) : fallback.page.marginBottom,
                marginLeft: ps ? pt2mm(safeNum(ps.leftMargin, 31.7 / 0.3528)) : fallback.page.marginLeft,
                marginRight: ps ? pt2mm(safeNum(ps.rightMargin, 31.7 / 0.3528)) : fallback.page.marginRight,
                marginHeader: fallback.page.marginHeader,
                marginFooter: fallback.page.marginFooter,
            };

            return {
                ...fallback,
                headings,
                paragraph,
                page,
            } as WordStyleConfig;
        });
    } catch (e) {
        console.warn('[getDocumentStyle] fallback to default style:', e);
        return fallback;
    }
}

/**
 * 读取当前 Word 文档，返回锚点格式文本
 * 每次操作前调用，§N 始终反映当前文档状态
 */
export async function readDocument(): Promise<string> {
    return Word.run(async (ctx) => {
        const body = ctx.document.body;
        // getOoxml() 返回完整的 Flat OPC XML
        const ooxml = body.getOoxml();
        await ctx.sync();

        const converter = new OOXMLConverter();
        const anchored = await converter.convertFromXml(ooxml.value, { imageMode: 'skip' });
        return anchored;
    });
}

// ─────────────────────────────────────────────
// 指令执行
// ─────────────────────────────────────────────

export async function executeCommands(commands: ICommand[]): Promise<ICommandResult> {
    const applied: ICommand[] = [];
    const failed: Array<{ command: ICommand; reason: string }> = [];

    // 逐条执行，保证顺序（后一条依赖前一条的结果）
    for (const cmd of commands) {
        try {
            await executeSingleCommand(cmd);
            applied.push(cmd);
        } catch (e: any) {
            failed.push({ command: cmd, reason: e.message });
        }
    }

    return {
        success: failed.length === 0,
        message: `Applied ${applied.length}/${commands.length} commands`,
        applied,
        failed,
    };
}

async function executeSingleCommand(cmd: ICommand): Promise<void> {
    switch (cmd.action) {
        case 'replace_text': return cmdReplaceText(cmd);
        case 'change_style': return cmdChangeStyle(cmd);
        case 'insert_after': return cmdInsertAfter(cmd);
        case 'delete': return cmdDelete(cmd);
        case 'replace_cell': return cmdReplaceCell(cmd);
        default:
            throw new Error(`Unknown action: ${(cmd as any).action}`);
    }
}

// ─────────────────────────────────────────────
// replace_text
// 替换段落的纯文本内容，保留段落样式
// ─────────────────────────────────────────────

async function cmdReplaceText(cmd: Extract<ICommand, { action: 'replace_text' }>): Promise<void> {
    const style = await getDocumentStyle();
    const ooxmls = await markdownToWordOOXML(cmd.new_text || '', style);
    await Word.run(async (ctx) => {
        const idx = anchorToIndex(cmd.anchor);
        const paragraphs = ctx.document.body.paragraphs;
        paragraphs.load('items');
        await ctx.sync();

        if (idx >= paragraphs.items.length) {
            throw new Error(`§${idx + 1} out of range (${paragraphs.items.length} paragraphs)`);
        }

        const para = paragraphs.items[idx];
        // 清空段落内所有 range，插入新文本
        let range = para.getRange(Word.RangeLocation.content);
        if (ooxmls && ooxmls.length > 0) {
            range = range.insertOoxml(ooxmls[0].ooxml, Word.InsertLocation.replace);
            for (let i = 1; i < ooxmls.length; i++) {
                range = range.insertOoxml(ooxmls[i].ooxml, Word.InsertLocation.after);
            }
        } else {
            range.insertText(cmd.new_text || '', Word.InsertLocation.replace);
        }
        await ctx.sync();
    });
}

// ─────────────────────────────────────────────
// change_style
// 修改段落样式（H1/H2/P/LB 等标签 → Word 样式名）
// ─────────────────────────────────────────────

async function cmdChangeStyle(cmd: Extract<ICommand, { action: 'change_style' }>): Promise<void> {
    await Word.run(async (ctx) => {
        const idx = anchorToIndex(cmd.anchor);
        const paragraphs = ctx.document.body.paragraphs;
        paragraphs.load('items');
        await ctx.sync();

        if (idx >= paragraphs.items.length) {
            throw new Error(`§${idx + 1} out of range`);
        }

        const wordStyle = STYLE_TAG_TO_WORD[cmd.new_style] ?? cmd.new_style;
        paragraphs.items[idx].styleBuiltIn = wordStyle as any;
        await ctx.sync();
    });
}

// ─────────────────────────────────────────────
// insert_after
// 在指定段落后插入新段落
// ─────────────────────────────────────────────

async function cmdInsertAfter(cmd: Extract<ICommand, { action: 'insert_after' }>): Promise<void> {
    const style = await getDocumentStyle();
    const ooxmls = await markdownToWordOOXML(cmd.text || '', style);
    await Word.run(async (ctx) => {
        const idx = anchorToIndex(cmd.anchor);
        const paragraphs = ctx.document.body.paragraphs;
        paragraphs.load('items');
        await ctx.sync();

        if (idx >= paragraphs.items.length) {
            throw new Error(`§${idx + 1} out of range`);
        }

        const wordStyle = STYLE_TAG_TO_WORD[cmd.style] ?? cmd.style;
        let afterRange = paragraphs.items[idx].getRange(Word.RangeLocation.end);

        if (ooxmls && ooxmls.length > 0) {
            for (let i = 0; i < ooxmls.length; i++) {
                afterRange = afterRange.insertOoxml(ooxmls[i].ooxml, Word.InsertLocation.after);
            }
        } else {
            // 插入段落符 + 文本
            const newPara = afterRange.insertParagraph(cmd.text || '', Word.InsertLocation.after);
            newPara.styleBuiltIn = wordStyle as any;
        }
        await ctx.sync();
    });
}

// ─────────────────────────────────────────────
// delete
// 删除指定段落
// ─────────────────────────────────────────────

async function cmdDelete(cmd: Extract<ICommand, { action: 'delete' }>): Promise<void> {
    await Word.run(async (ctx) => {
        const idx = anchorToIndex(cmd.anchor);
        const paragraphs = ctx.document.body.paragraphs;
        paragraphs.load('items');
        await ctx.sync();

        if (idx >= paragraphs.items.length) {
            throw new Error(`§${idx + 1} out of range`);
        }

        // 选中整段（含段落符），清空内容
        // Office JS 没有直接删段落的 API，用 delete() 清空 range
        const range = paragraphs.items[idx].getRange(Word.RangeLocation.whole);
        range.delete();
        await ctx.sync();
    });
}

// ─────────────────────────────────────────────
// replace_cell
// 替换表格单元格内容
// anchor = "§7-R1"，col 从 0 开始
// ─────────────────────────────────────────────

async function cmdReplaceCell(cmd: Extract<ICommand, { action: 'replace_cell' }>): Promise<void> {
    const style = await getDocumentStyle();
    const ooxmls = await markdownToWordOOXML(cmd.new_text || '', style);
    await Word.run(async (ctx) => {
        const { tableIndex, rowIndex } = parseCellAnchor(cmd.anchor);

        const tables = ctx.document.body.tables;
        tables.load('items');
        await ctx.sync();

        if (tableIndex >= tables.items.length) {
            throw new Error(`Table §${tableIndex + 1} not found (${tables.items.length} tables)`);
        }

        const table = tables.items[tableIndex];
        const cell = table.getCell(rowIndex, cmd.col);
        cell.load('body');
        await ctx.sync();

        let range = cell.body.getRange(Word.RangeLocation.content);
        if (ooxmls && ooxmls.length > 0) {
            range = range.insertOoxml(ooxmls[0].ooxml, Word.InsertLocation.replace);
            for (let i = 1; i < ooxmls.length; i++) {
                range = range.insertOoxml(ooxmls[i].ooxml, Word.InsertLocation.after);
            }
        } else {
            range.insertText(cmd.new_text || '', Word.InsertLocation.replace);
        }
        await ctx.sync();
    });
}