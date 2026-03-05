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

function parseCellAnchor(anchor: string): { anchorIndex: number; rowIndex: number } {
    const m = anchor.match(/^§(\d+)-R(\d+)$/);
    if (!m) throw new Error(`Invalid cell anchor: ${anchor}`);
    return {
        anchorIndex: parseInt(m[1], 10) - 1,  // 全局块序号，0-based
        rowIndex: parseInt(m[2], 10),
    };
}

type BlockInfo =
    | { type: 'paragraph'; paraIndex: number }   // body 直属段落，在 paragraphs.items 中的序号
    | { type: 'table'; tableIndex: number };

/**
 * 解析 OOXML，返回 body 直属块的有序列表
 * 只计 <w:p> 和 <w:tbl>，跳过 <w:sectPr> 等
 * 
 * 注意：paraIndex 只计 body 直属的 <w:p>，不含表格内段落
 * 这样才能和 body.paragraphs 对齐——不对，body.paragraphs 包含单元格段落
 * 所以这里记录的是"第几个直属 p"，需要另外处理
 */
function parseBodyBlocks(xml: string): BlockInfo[] {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    // w:body 在命名空间下，用 getElementsByTagNameNS 或直接 querySelector
    const bodyEl = doc.getElementsByTagNameNS(
        'http://schemas.openxmlformats.org/wordprocessingml/2006/main', 'body'
    )[0];
    if (!bodyEl) throw new Error('No w:body found in OOXML');

    const blocks: BlockInfo[] = [];
    let paraIndex = 0;
    let tableIndex = 0;

    for (const child of Array.from(bodyEl.children)) {
        const tag = child.localName;
        if (tag === 'p') {
            blocks.push({ type: 'paragraph', paraIndex: paraIndex++ });
        } else if (tag === 'tbl') {
            blocks.push({ type: 'table', tableIndex: tableIndex++ });
        }
        // sectPr 等跳过
    }
    return blocks;
}

/**
 * 根据 §N 锚点，从当前文档 OOXML 解析出块信息
 * 在 Word.run 内部调用，ctx 已经可用
 */
async function resolveAnchor(
    ctx: Word.RequestContext,
    anchor: string
): Promise<{ block: BlockInfo; paragraphs: Word.ParagraphCollection; tables: Word.TableCollection }> {
    const idx = anchorToIndex(anchor); // 0-based

    const body = ctx.document.body;
    const ooxmlResult = body.getOoxml();
    const paragraphs = body.paragraphs;
    const tables = body.tables;
    paragraphs.load('items');
    tables.load('items');
    await ctx.sync();

    const blocks = parseBodyBlocks(ooxmlResult.value);

    if (idx >= blocks.length) {
        throw new Error(`${anchor} out of range (${blocks.length} blocks)`);
    }

    return { block: blocks[idx], paragraphs, tables };
}

/**
 * body.paragraphs 包含单元格内段落，需要过滤出 body 直属的段落
 * 通过比较段落的 parentBody 来判断——Office JS 不直接支持
 * 
 * 替代方案：用 OOXML 中直属 <w:p> 的计数，
 * 在 paragraphs.items 里跳过属于表格的段落
 * 判断方法：段落的 parentTableNestingLevel === 0 才是直属
 */
async function getDirectBodyParagraphs(
    ctx: Word.RequestContext,
    paragraphs: Word.ParagraphCollection
): Promise<Word.Paragraph[]> {
    // tableNestingLevel: 0 = 不在表格里，即 body 直属
    paragraphs.items.forEach(p => p.load('tableNestingLevel'));
    await ctx.sync();
    return paragraphs.items.filter(p => p.tableNestingLevel === 0);
}

/**
 * 解析 OOXML，遍历 body 直属的 <w:p> 和 <w:tbl>，
 * 找到第 anchorIndex 个块，返回它是第几个表格（0-based）
 */
function getTableIndexFromOoxml(xml: string, anchorIndex: number): number {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xml, 'application/xml');

    // 找到 w:body 的直接子节点中的 w:p 和 w:tbl
    const body = doc.querySelector('body');
    if (!body) throw new Error('No body in OOXML');

    let blockIndex = 0;
    let tableIndex = 0;

    for (const child of Array.from(body.children)) {
        const tag = child.localName; // 'p' or 'tbl' or 'sectPr' etc.
        if (tag === 'p') {
            if (blockIndex === anchorIndex) {
                throw new Error(`§${anchorIndex + 1} is a paragraph, not a table`);
            }
            blockIndex++;
        } else if (tag === 'tbl') {
            if (blockIndex === anchorIndex) {
                return tableIndex; // ✅ 找到了
            }
            blockIndex++;
            tableIndex++;
        }
        // sectPr 等其他节点跳过，不计入锚点
    }

    throw new Error(`§${anchorIndex + 1} out of range`);
}

/**
 * §N → 文档中第 N 个块，找到对应的表格
 * 通过比较段落数量和表格位置来定位
 */
async function findTableByAnchorIndex(
    ctx: Word.RequestContext,
    anchorIndex: number  // §N 对应的 0-based 全局块序号
): Promise<Word.Table> {
    const body = ctx.document.body;

    // 从 OOXML 解析块结构，确定第 anchorIndex 个块是第几个表格
    const ooxml = body.getOoxml();
    await ctx.sync();

    // 解析 XML，按顺序数 <w:p>（body直属）和 <w:tbl>，找到 anchorIndex 对应的表格序号
    const tableIndex = getTableIndexFromOoxml(ooxml.value, anchorIndex);

    const tables = body.tables;
    tables.load('items');
    await ctx.sync();

    if (tableIndex < 0 || tableIndex >= tables.items.length) {
        throw new Error(`§${anchorIndex + 1} is not a table`);
    }
    return tables.items[tableIndex];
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

            // ── 检查是否有选择的文字 ──────────────────────────
            const selection = ctx.document.getSelection();
            selection.load(['text', 'isEmpty']);
            await ctx.sync();

            // 如果有选择内容，提取当前选择的段落样式
            if (!selection.isEmpty) {
                // 获取选择所在的段落
                const selectedParagraph = selection.paragraphs.getFirstOrNullObject();
                selectedParagraph.load(['styleBuiltIn', 'font/size', 'font/name', 'font/bold', 'font/color',
                    'paragraphFormat/alignment', 'paragraphFormat/spaceBeforeParagraph',
                    'paragraphFormat/spaceAfterParagraph', 'paragraphFormat/lineSpacing',
                    'paragraphFormat/firstLineIndent']);
                await ctx.sync();

                const selectedPFontSize = safeNum(selectedParagraph.font?.size, fallback.paragraph.fontSize as number);
                const selectedPFmt = (selectedParagraph as any).paragraphFormat;

                // 构建段落样式
                const paragraphStyle: ParagraphStyle = {
                    fontSize: selectedPFontSize,
                    fontFamily: selectedParagraph.font?.name || fallback.paragraph.fontFamily,
                    bold: selectedParagraph.font?.bold ?? false,
                    color: selectedParagraph.font?.color || undefined,
                    alignment: selectedPFmt ? mapAlignment(selectedPFmt.alignment) : fallback.paragraph.alignment,
                    spaceBefore: selectedPFmt ? safeNum(selectedPFmt.spaceBefore, fallback.paragraph.spaceBefore) : fallback.paragraph.spaceBefore,
                    spaceAfter: selectedPFmt ? safeNum(selectedPFmt.spaceAfter, fallback.paragraph.spaceAfter) : fallback.paragraph.spaceAfter,
                    // lineSpacing 为绝对 pt 值，转换为倍数（Office 基准行高 ≈ 字号×1.2）
                    lineSpacing: selectedPFmt ? safeNum(selectedPFmt.lineSpacing / (selectedPFontSize * 1.2), fallback.paragraph.lineSpacing) : fallback.paragraph.lineSpacing,
                    firstLineIndent: selectedPFmt ? safeNum(selectedPFmt.firstLineIndent, fallback.paragraph.firstLineIndent) : fallback.paragraph.firstLineIndent,
                };

                // 检查是否是标题样式
                const styleBuiltIn = selectedParagraph.styleBuiltIn;
                let selectedHeadings: WordStyleConfig['headings'] = fallback.headings;

                if (styleBuiltIn) {
                    // 提取标题级别
                    const headingMatch = styleBuiltIn.match(/Heading\s+(\d+)/i);
                    if (headingMatch) {
                        const level = parseInt(headingMatch[1], 10);
                        const validLevels = [1, 2, 3, 4, 5, 6] as const;
                        if (validLevels.includes(level as any)) {
                            const headingKey: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' = `h${level}` as any;

                            // 读取对应的标题样式
                            const headingStyle = ctx.document.getStyles().getByNameOrNullObject(`Heading ${level}`);
                            headingStyle.load(['font/size', 'font/name', 'font/bold',
                                'paragraphFormat/alignment', 'paragraphFormat/spaceBeforeParagraph',
                                'paragraphFormat/spaceAfterParagraph', 'paragraphFormat/lineSpacing']);
                            await ctx.sync();

                            const fallbackH = fallback.headings[headingKey];
                            const fallbackSize = parseFloat(String(fallbackH.fontSize));
                            const hFontSize = safeNum(headingStyle.font?.size, fallbackSize);
                            const hFmt = headingStyle.paragraphFormat;

                            selectedHeadings = {
                                ...fallback.headings,
                                [headingKey]: {
                                    fontSize: String(hFontSize),
                                    fontFamily: headingStyle.font?.name || fallbackH.fontFamily,
                                    bold: headingStyle.font?.bold ?? true,
                                    alignment: hFmt ? mapAlignment(hFmt.alignment) : fallbackH.alignment,
                                    spaceBefore: hFmt ? safeNum(hFmt.spaceBefore, fallbackH.spaceBefore) : fallbackH.spaceBefore,
                                    spaceAfter: hFmt ? safeNum(hFmt.spaceAfter, fallbackH.spaceAfter) : fallbackH.spaceAfter,
                                    lineSpacing: hFmt ? safeNum(hFmt.lineSpacing / (hFontSize * 1.2), fallbackH.lineSpacing) : fallbackH.lineSpacing,
                                },
                            };
                        }
                    }
                }

                // 只返回段落配置（如果选择的是标题，也包含标题配置）
                return {
                    ...fallback,
                    paragraph: paragraphStyle,
                    headings: selectedHeadings,
                    // 保持 page 为默认值
                } as WordStyleConfig;
            }

            // ── 如果没有选择，使用原来的逻辑 ──────────────────────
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

function buildStyleFromParagraph(para: Word.Paragraph): WordStyleConfig {
    const fallback = getStyleConfig(i18n.resolvedLanguage || 'en-US');

    const safeNum = (v: number, def: number) =>
        (v != null && !isNaN(v) && v > 0) ? v : def;

    const mapAlignment = (al: string): ParagraphStyle['alignment'] => {
        if (al === 'centered') return 'center';
        if (al === 'right') return 'end';
        if (al === 'justified') return 'both';
        return 'start';
    };

    const pFmt = (para as any).paragraphFormat;
    const fontSize = safeNum(para.font?.size, fallback.paragraph.fontSize as number);

    return {
        ...fallback,
        paragraph: {
            fontSize,
            fontFamily: para.font?.name || fallback.paragraph.fontFamily,
            bold: para.font?.bold ?? false,
            color: para.font?.color || undefined,
            alignment: pFmt ? mapAlignment(pFmt.alignment) : fallback.paragraph.alignment,
            spaceBefore: pFmt ? safeNum(pFmt.spaceBefore, fallback.paragraph.spaceBefore) : fallback.paragraph.spaceBefore,
            spaceAfter: pFmt ? safeNum(pFmt.spaceAfter, fallback.paragraph.spaceAfter) : fallback.paragraph.spaceAfter,
            lineSpacing: pFmt ? safeNum(pFmt.lineSpacing / (fontSize * 1.2), fallback.paragraph.lineSpacing) : fallback.paragraph.lineSpacing,
            firstLineIndent: pFmt ? safeNum(pFmt.firstLineIndent, fallback.paragraph.firstLineIndent) : fallback.paragraph.firstLineIndent,
        },
    };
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

async function cmdReplaceText(
    cmd: Extract<ICommand, { action: 'replace_text' }>
): Promise<void> {
    await Word.run(async (ctx) => {
        const { block, paragraphs, tables } = await resolveAnchor(ctx, cmd.anchor);

        if (block.type === 'table') {
            throw new Error(`${cmd.anchor} is a table, not a paragraph`);
        }

        const directParas = await getDirectBodyParagraphs(ctx, paragraphs);
        const para = directParas[block.paraIndex];
        if (!para) throw new Error(`${cmd.anchor} paragraph not found`);

        // 直接从目标段落读样式
        para.load(['font/size', 'font/name', 'font/bold', 'font/color',
            'paragraphFormat/alignment', 'paragraphFormat/spaceBeforeParagraph',
            'paragraphFormat/spaceAfterParagraph', 'paragraphFormat/lineSpacing',
            'paragraphFormat/firstLineIndent']);
        await ctx.sync();

        const style = buildStyleFromParagraph(para);
        const ooxmls = await markdownToWordOOXML(cmd.new_text || '', style);

        let range = para.getRange(Word.RangeLocation.content);
        if (ooxmls?.length > 0) {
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

// ── change_style ──────────────────────────────────────────────

async function cmdChangeStyle(
    cmd: Extract<ICommand, { action: 'change_style' }>
): Promise<void> {
    await Word.run(async (ctx) => {
        const { block, paragraphs } = await resolveAnchor(ctx, cmd.anchor);

        if (block.type === 'table') {
            throw new Error(`${cmd.anchor} is a table, not a paragraph`);
        }

        const directParas = await getDirectBodyParagraphs(ctx, paragraphs);
        const para = directParas[block.paraIndex];
        if (!para) throw new Error(`${cmd.anchor} paragraph not found`);

        const wordStyle = STYLE_TAG_TO_WORD[cmd.new_style] ?? cmd.new_style;
        para.styleBuiltIn = wordStyle as any;
        await ctx.sync();
    });
}

// ── insert_after ──────────────────────────────────────────────
async function cmdInsertAfter(
    cmd: Extract<ICommand, { action: 'insert_after' }>
): Promise<void> {
    await Word.run(async (ctx) => {
        const { block, paragraphs, tables } = await resolveAnchor(ctx, cmd.anchor);
        const wordStyle = STYLE_TAG_TO_WORD[cmd.style] ?? cmd.style;

        // 先定位目标块，读取样式所需段落
        let stylePara: Word.Paragraph | null = null;

        if (block.type === 'paragraph') {
            const directParas = await getDirectBodyParagraphs(ctx, paragraphs);
            const para = directParas[block.paraIndex];
            if (!para) throw new Error(`${cmd.anchor} paragraph not found`);
            stylePara = para;
        } else {
            // 表格：取第一个单元格的第一个段落作为样式来源
            const table = tables.items[block.tableIndex];
            const cell = table.getCell(0, 0);
            cell.load('body');
            await ctx.sync();
            const paras = cell.body.paragraphs;
            paras.load('items');
            await ctx.sync();
            stylePara = paras.items[0] ?? null;
        }

        // 读取段落样式
        if (stylePara) {
            stylePara.load(['font/size', 'font/name', 'font/bold', 'font/color',
                'paragraphFormat/alignment', 'paragraphFormat/spaceBeforeParagraph',
                'paragraphFormat/spaceAfterParagraph', 'paragraphFormat/lineSpacing',
                'paragraphFormat/firstLineIndent']);
            await ctx.sync();
        }

        const style = stylePara
            ? buildStyleFromParagraph(stylePara)
            : getStyleConfig(i18n.resolvedLanguage || 'en-US');

        const ooxmls = await markdownToWordOOXML(cmd.text || '', style);

        // 执行插入
        if (block.type === 'paragraph') {
            const directParas = await getDirectBodyParagraphs(ctx, paragraphs);
            const para = directParas[block.paraIndex];
            const afterRange = para.getRange(Word.RangeLocation.end);
            if (ooxmls?.length > 0) {
                let r = afterRange;
                for (const item of ooxmls) {
                    r = r.insertOoxml(item.ooxml, Word.InsertLocation.after);
                }
            } else {
                const newPara = afterRange.insertParagraph(cmd.text || '', Word.InsertLocation.after);
                newPara.styleBuiltIn = wordStyle as any;
            }
        } else {
            const table = tables.items[block.tableIndex];
            if (ooxmls?.length > 0) {
                let r = table.getRange(Word.RangeLocation.whole);
                for (const item of ooxmls) {
                    r = r.insertOoxml(item.ooxml, Word.InsertLocation.after);
                }
            } else {
                table.insertParagraph(cmd.text || '', Word.InsertLocation.after)
                    .styleBuiltIn = wordStyle as any;
            }
        }

        await ctx.sync();
    });
}

// ── delete ────────────────────────────────────────────────────

async function cmdDelete(
    cmd: Extract<ICommand, { action: 'delete' }>
): Promise<void> {
    await Word.run(async (ctx) => {
        const { block, paragraphs, tables } = await resolveAnchor(ctx, cmd.anchor);

        let range: Word.Range;
        if (block.type === 'paragraph') {
            const directParas = await getDirectBodyParagraphs(ctx, paragraphs);
            const para = directParas[block.paraIndex];
            if (!para) throw new Error(`${cmd.anchor} paragraph not found`);
            range = para.getRange(Word.RangeLocation.whole);
        } else {
            range = tables.items[block.tableIndex].getRange(Word.RangeLocation.whole);
        }

        range.delete();
        await ctx.sync();
    });
}

// ── replace_cell ──────────────────────────────────────────────

async function cmdReplaceCell(
    cmd: Extract<ICommand, { action: 'replace_cell' }>
): Promise<void> {
    const m = cmd.anchor.match(/^§(\d+)-R(\d+)$/);
    if (!m) throw new Error(`Invalid cell anchor: ${cmd.anchor}`);
    const blockAnchor = `§${m[1]}`;
    const rowIndex = parseInt(m[2], 10);

    await Word.run(async (ctx) => {
        const { block, tables } = await resolveAnchor(ctx, blockAnchor);

        if (block.type !== 'table') {
            throw new Error(`${blockAnchor} is not a table`);
        }

        const cell = tables.items[block.tableIndex].getCell(rowIndex, cmd.col);
        cell.load('body');
        await ctx.sync();

        // 取 cell 内第一个段落读样式
        const paras = cell.body.paragraphs;
        paras.load('items');
        await ctx.sync();

        const firstPara = paras.items[0];
        if (firstPara) {
            firstPara.load(['font/size', 'font/name', 'font/bold', 'font/color',
                'paragraphFormat/alignment', 'paragraphFormat/spaceBeforeParagraph',
                'paragraphFormat/spaceAfterParagraph', 'paragraphFormat/lineSpacing',
                'paragraphFormat/firstLineIndent']);
            await ctx.sync();
        }

        const style = firstPara ? buildStyleFromParagraph(firstPara) : getStyleConfig(i18n.resolvedLanguage || 'en-US');
        const ooxmls = await markdownToWordOOXML(cmd.new_text || '', style);

        let range = cell.body.getRange(Word.RangeLocation.content);
        if (ooxmls?.length > 0) {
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