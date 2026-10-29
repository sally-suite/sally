/// <reference types="wps-jsapi-declare" />
/**
 * OOXMLCommandExecutor (WPS JS 版本)
 * 执行层：接收 §N 指令，通过 WPS JS 直接操作 Word 文档
 *
 * 流程:
 *   1. readDocument()         → 读取当前 OOXML，转成锚点格式给 LLM
 *   2. executeCommands([...]) → LLM 输出指令，按 §N 索引找段落执行
 *
 * 不修改文档结构（不加 ContentControl），操作完成后不留痕迹
 *
 * 特殊锚点:
 *   §0  → 插入文档最前面（或文档为空时插入）
 */

import OOXMLConverter from 'chat-list/utils/ooxml-converter';
import { markdownToWordOOXML } from 'chat-list/utils/mark-to-ooxml';
import { WordStyleConfig, ParagraphStyle } from 'chat-list/types/word-style';
import { getStyleConfig } from 'chat-list/config/word-style';
import i18n from 'chat-list/locales/i18n';
import { buildWordChartFlatOpc } from 'chat-list/utils/word-chart';
import {
    extractTopLevelParagraphIdsFromBodyOoxml,
    normalizeStableIdToken,
    parseParagraphAnchor,
} from 'chat-list/utils/paragraph-anchor-id';

// ─────────────────────────────────────────────
// 指令类型
// ─────────────────────────────────────────────

import { IDocCommand as ICommand, IDocCommandResult as ICommandResult } from 'chat-list/types/api/doc';

declare const wps: any;

// ─────────────────────────────────────────────
// 样式映射：锚点格式标签 → Word 样式名
// ─────────────────────────────────────────────

const STYLE_TAG_TO_WORD: Record<string, string> = {
    H1: '标题 1',
    H2: '标题 2',
    H3: '标题 3',
    H4: '标题 4',
    H5: '标题 5',
    H6: '标题 6',
    Title: '标题',
    Subtitle: '副标题',
    P: '正文',
    LB: 'List Bullet',
    LN: 'List Number',
};

// ─────────────────────────────────────────────
// 核心工具
// ─────────────────────────────────────────────

/**
 * 解析锚点
 * "§3" -> type: 'paragraph', index: 2
 * "T1" -> type: 'table', index: 0
 * "§0" -> type: 'document_start'
 */
function resolveAnchor(anchor: string): { type: 'paragraph' | 'table', index: number, stableId?: string } | { type: 'document_start' } {
    if (anchor === '§0') return { type: 'document_start' };

    if (anchor.startsWith('T')) {
        const n = parseInt(anchor.substring(1), 10);
        if (isNaN(n) || n < 1) throw new Error(`Invalid table anchor: ${anchor}`);
        return { type: 'table', index: n - 1 };
    }
    if (anchor.startsWith('@')) {
        const parsed = parseParagraphAnchor(anchor);
        if (parsed.kind === 'stable' || parsed.kind === 'both') {
            return { type: 'paragraph', index: -1, stableId: parsed.stableId };
        }
        throw new Error(`Invalid paragraph anchor: ${anchor}`);
    }
    if (anchor.startsWith('§')) {
        const parsed = parseParagraphAnchor(anchor);
        if (parsed.kind === 'stable' || parsed.kind === 'both') {
            return { type: 'paragraph', index: -1, stableId: parsed.stableId };
        }
        if (parsed.kind === 'index') {
            return { type: 'paragraph', index: parsed.index - 1 };
        }
        throw new Error(`Invalid paragraph anchor: ${anchor}`);
    }

    throw new Error(`Invalid anchor format: ${anchor}`);
}

/**
 * 解析单元格锚点 "T{n}-R{row}-C{col}"（行列均 0 起，如 "T1-R0-C2"）
 * 非单元格锚点返回 null。
 * 注意：单元格锚点在 ResolvedMap 中按其基础锚点 T{n} 落到表格条目，
 * 由各命令（apply_style / get_style / focus / replace_cell）内部解析行列。
 */
function parseCellAnchor(anchor: string): { table: string; tableIdx: number; row: number; col: number } | null {
    const m = anchor.match(/^T(\d+)-R(\d+)-C(\d+)$/);
    if (!m) return null;
    return {
        table: `T${m[1]}`,
        tableIdx: parseInt(m[1], 10) - 1,
        row: parseInt(m[2], 10),
        col: parseInt(m[3], 10),
    };
}

/**
 * 展开多 anchor 命令："§1,§3,§5" → 三条相同操作的独立命令
 * anchor 中的空白会被忽略，单 anchor 直接返回原命令（零拷贝）
 */
function expandCommands(commands: ICommand[]): ICommand[] {
    const out: ICommand[] = [];
    for (const cmd of commands) {
        if (!cmd.anchor) {
            out.push({ ...cmd, anchor: '§0' } as any);
            continue;
        }
        const parts = cmd.anchor.split(',').map(s => s.trim()).filter(Boolean);
        if (parts.length <= 1) {
            out.push(cmd);
        } else {
            for (const anchor of parts) {
                out.push({ ...cmd, anchor });
            }
        }
    }
    return out;
}




/**
 * 从 WPS 段落对象构建 WordStyleConfig
 */
function buildRawStyleFromParagraph(para: any): Partial<WordStyleConfig> {
    const safeNum = (v: number) => {
        if (v != null && !isNaN(v) && v > 0 && v !== 9999999) return v;
        return undefined;
    };

    const mapAlignment = (al: number): ParagraphStyle['alignment'] | undefined => {
        if (al === 9999999) return undefined;
        // WPS alignment: 0=Left, 1=Center, 2=Right, 3=Justify
        switch (al) {
            case 1: return 'center';
            case 2: return 'end';
            case 3: return 'both';
            default: return 'start';
        }
    };

    const font = para.Range.Font;
    const pf = para.Format;

    const fontSize = safeNum(font.Size);

    let boldValue: boolean | undefined = font.Bold === 1 || font.Bold === -1 || font.Bold === true;
    if (font.Bold === 9999999) {
        boldValue = undefined;
    }

    let fontFamily: string | undefined = font.Name;
    if (!fontFamily || fontFamily === "9999999") {
        fontFamily = undefined;
    }

    return {
        paragraph: {
            fontSize,
            fontFamily,
            bold: boldValue,
            color: undefined,
            alignment: mapAlignment(pf.Alignment),
            spaceBefore: safeNum(pf.SpaceBefore),
            spaceAfter: safeNum(pf.SpaceAfter),
            lineSpacing: safeNum(pf.LineSpacing ? pf.LineSpacing / 12 : 0),
            firstLineIndent: safeNum(pf.FirstLineIndent),
        } as ParagraphStyle,
    };
}

function mergeStyleWithFallback(raw: Partial<WordStyleConfig> | null): WordStyleConfig {
    const fallback = getStyleConfig(i18n.resolvedLanguage || 'en-US');
    if (!raw || !raw.paragraph) return fallback;

    const p = raw.paragraph;
    const f = fallback.paragraph as ParagraphStyle;

    return {
        ...fallback,
        paragraph: {
            fontSize: p.fontSize ?? f.fontSize,
            fontFamily: p.fontFamily ?? f.fontFamily,
            bold: p.bold ?? f.bold ?? false,
            color: p.color ?? f.color,
            alignment: p.alignment ?? f.alignment,
            spaceBefore: p.spaceBefore ?? f.spaceBefore,
            spaceAfter: p.spaceAfter ?? f.spaceAfter,
            lineSpacing: p.lineSpacing ?? f.lineSpacing,
            firstLineIndent: p.firstLineIndent ?? f.firstLineIndent,
        } as ParagraphStyle,
    };
}

/**
 * 从候选样式中取出现频率最高的（按 fontSize + fontFamily 组合分组）
 * 用于自动推断文档的"真实"正文样式
 */
function pickMostFrequentStyle(candidates: Partial<WordStyleConfig>[]): Partial<WordStyleConfig> | null {
    if (candidates.length === 0) return null;

    const freq = new Map<string, { count: number; style: Partial<WordStyleConfig> }>();
    for (const s of candidates) {
        const key = `${s.paragraph?.fontSize ?? ''}_${s.paragraph?.fontFamily ?? ''}`;
        const existing = freq.get(key);
        if (existing) {
            existing.count++;
        } else {
            freq.set(key, { count: 1, style: s });
        }
    }

    let best: { count: number; style: Partial<WordStyleConfig> } | null = null;
    const entries = Array.from(freq.values());
    for (const entry of entries) {
        if (!best || entry.count > best.count) {
            best = entry;
        }
    }
    return best?.style ?? null;
}

/**
 * 根据锚点获取段落对象
 * 使用场景：调试、手动编辑、测试
 */
export function getObjectByAnchor(anchor: string): any {
    if (!anchor) throw new Error('Invalid anchor: empty');

    const doc = window.Application.ActiveDocument;
    if (!doc) throw new Error('No active document');

    // 处理 §N 格式
        if (anchor.startsWith('§')) {
            const parsed = parseParagraphAnchor(anchor);
            if (parsed.kind === 'stable' || parsed.kind === 'both') {
                const doc = window.Application.ActiveDocument;
                const xml = doc.Content.WordOpenXML;
                const ids = extractTopLevelParagraphIdsFromBodyOoxml(xml);
                const mapping = buildOOXMLToWPSMapping(false);
                const key = normalizeStableIdToken(parsed.stableId);
                for (let i = 0; i < ids.length; i++) {
                    if (ids[i] && normalizeStableIdToken(ids[i]!) === key) {
                        const para = mapping.get(i + 1);
                        if (para) return para;
                    }
                }
                throw new Error(`Paragraph id not found: ${anchor}`);
            }
            const n = parsed.kind === 'index' ? parsed.index : parseInt(anchor.substring(1), 10);
            if (isNaN(n) || n < 1) throw new Error(`Invalid paragraph anchor: ${anchor}`);

            const mapping = buildOOXMLToWPSMapping(false);
            const para = mapping.get(n);
            if (!para) throw new Error(`Paragraph ${anchor} not found in document`);

            return para;
        }

    // 处理 T# 格式（表格）
    if (anchor.startsWith('T')) {
        const n = parseInt(anchor.substring(1), 10);
        if (isNaN(n) || n < 1) throw new Error(`Invalid table anchor: ${anchor}`);

        const table = doc.Tables.Item(n);
        if (!table) throw new Error(`Table ${anchor} not found`);

        return table;
    }

    throw new Error(`Unknown anchor format: ${anchor}`);
}

/**
 * 过滤段落文本：移除特殊字符和空格
 */
function filterParagraphText(para: any): string {
    const text = String(para?.Range?.Text ?? '')
        .replace(/[\r\x07]/g, '')
        .trim();
    return text;
}

/**
 * 检查段落是否为空（使用过滤后的文本）
 */
function isParagraphEmpty(para: any): boolean {
    const filtered = filterParagraphText(para);
    return filtered.length === 0;
}


// ── 挂载到window全局作用域 ──────────────────────────────
declare global {
    interface Window {
        getObjectByAnchor: typeof getObjectByAnchor;
    }
}

if (typeof window !== 'undefined') {
    (window as any).getObjectByAnchor = getObjectByAnchor;
}


export async function readDocument(): Promise<string> {
    const doc = window.Application.ActiveDocument;
    const range = doc.Content;
    const xml = range.WordOpenXML;

    const converter = new OOXMLConverter();
    const anchored = await converter.convertFromXml(xml, {
        imageMode: 'skip',
        includeTableParagraphs: false,
    });
    return anchored;
}

// ─────────────────────────────────────────────
// 强制重绘
// ─────────────────────────────────────────────

async function forceRepaint(applied: ICommand[], map: ResolvedMap): Promise<void> {
    try {
        const lastNonDelete = applied
            .filter(c => c.action !== 'delete')
            .at(-1);

        if (lastNonDelete) {
            const baseAnchor = lastNonDelete.anchor.replace(/-R\d+(?:-C\d+)?$/, '');
            const entry = map.get(baseAnchor);
            if (entry && (entry.type === 'paragraph' || entry.type === 'table')) {
                // entry.obj.Range.Collapse(1);
                // entry.obj.Range.Select();

                // await new Promise(resolve => setTimeout(resolve, 1000));
                entry.obj.Range.Collapse(1); // 0 = wdCollapseEnd
                entry.obj.Range.Select();
                return;
            }
        }

        // 兜底：全是 delete 或 entry 不可用，取文档第一个段落
        const sel = window.Application.Selection;
        sel.Collapse(1);
        sel.Select();
    } catch { }
}


/**
 * 构建OOXML§N到WPS Paragraphs的映射
 * 考虑WPS中表格每一行末尾的额外空段落
 * 
 * OOXML: w:p 段落、w:tbl 表格（表格内包含段落）
 * WPS: Paragraphs（包括表格内段落 + 每行末尾的空段落）
 * 
 * 映射关系：
 *   - OOXML中的w:p → WPS中的段落（1个）
 *   - OOXML中表格的单元格段落 → WPS中的段落（1个）
 *   - OOXML中表格的每一行 → WPS中额外多1个空段落
 */
function buildOOXMLToWPSMapping(includeTableParagraphs: boolean = false): Map<number, any> {
    const doc = window.Application.ActiveDocument;
    const allParaCount = doc.Paragraphs.Count;
    const mapping = new Map<number, any>(); // §N (1-based) -> WPS段落对象

    let index = 1;
    for (let i = 1; i <= allParaCount; i++) {
        const para = doc.Paragraphs.Item(i);
        const inTable = para.Range.Information(12); // wdWithInTable

        // 根据参数决定是否跳过表格内的段落
        if (inTable && !includeTableParagraphs) {
            continue;
        }

        mapping.set(index, para);
        index++;
    }

    return mapping;
}

export async function executeCommands(commands: ICommand[]): Promise<ICommandResult> {
    // 展开多 anchor 命令（如 "§1,§3" → 两条独立命令）
    commands = expandCommands(commands);

    const applied: ICommand[] = [];
    const failed: Array<{ command: ICommand; reason: string }> = [];

    try {
        const doc = window.Application.ActiveDocument;

        // ── 预扫描段落样式，确定 normalStyle ─────────────────
        const allParas = doc.Paragraphs;
        const paraCount = allParas.Count;
        const normalCandidates: Partial<WordStyleConfig>[] = [];

        for (let i = 1; i <= paraCount; i++) {
            const para = allParas.Item(i);
            const styleName = String(para.Style ?? '');
            const isHeading = /^标题\s*\d?$/.test(styleName)
                || /^heading\s*\d?$/i.test(styleName)
                || styleName === '标题'
                || styleName === '副标题';

            if (!isHeading) {
                const filteredText = filterParagraphText(para);
                if (filteredText.length > 0) {
                    const rawStyle = buildRawStyleFromParagraph(para);
                    if (rawStyle.paragraph?.fontSize) {
                        normalCandidates.push(rawStyle);
                    }
                }
            }
        }

        const mostFrequentRaw = pickMostFrequentStyle(normalCandidates);
        const normalStyle: WordStyleConfig = mostFrequentRaw
            ? mergeStyleWithFallback(mostFrequentRaw)
            : getStyleConfig(i18n.resolvedLanguage || 'en-US');

        // ── 构建OOXML到WPS的精确映射 ───────────────────────
        // 考虑WPS表格每行末尾的额外空段落
        const mapping = buildOOXMLToWPSMapping(false);
        const bodyOoxml = doc.Content.WordOpenXML;
        const ooxmlParaIds = extractTopLevelParagraphIdsFromBodyOoxml(bodyOoxml);

        // ── 构建 ResolvedMap ──────────────────────────────
        const map: ResolvedMap = new Map();

        for (const cmd of commands) {
            const baseAnchor = cmd.anchor.replace(/-R\d+(?:-C\d+)?$/, '');
            if (map.has(baseAnchor)) continue;

            let resolved;
            try {
                resolved = resolveAnchor(baseAnchor);
            } catch (e: any) {
                failed.push({ command: cmd, reason: e.message });
                continue;
            }

            // ── §0：文档开头（空文档或插入最前面）──────────
            if (resolved.type === 'document_start') {
                map.set(baseAnchor, { type: 'document_start', doc });
                continue;
            }

            if (resolved.type === 'paragraph') {
                let obj: any;
                if (resolved.stableId) {
                    const key = normalizeStableIdToken(resolved.stableId);
                    for (let i = 0; i < ooxmlParaIds.length; i++) {
                        const pid = ooxmlParaIds[i];
                        if (pid && normalizeStableIdToken(pid) === key) {
                            obj = mapping.get(i + 1);
                            break;
                        }
                    }
                } else {
                    obj = mapping.get(resolved.index + 1);
                }
                if (!obj) {
                    failed.push({
                        command: cmd,
                        reason: resolved.stableId
                            ? `${baseAnchor} paragraph id not found`
                            : `${baseAnchor} paragraph not found (mapping索引 ${resolved.index + 1})`,
                    });
                    continue;
                }
                map.set(baseAnchor, { type: 'paragraph', obj });
            } else if (resolved.type === 'table') {
                // WPS Tables 是 1-indexed
                const obj = doc.Tables.Item(resolved.index + 1);
                if (!obj) {
                    failed.push({ command: cmd, reason: `${baseAnchor} table not found (out of range)` });
                    continue;
                }
                map.set(baseAnchor, { type: 'table', obj });
            }
        }

        // ── 逐条执行 ──────────────────────────────────────
        const insertionTail: Map<string, number> = new Map();
        const dummyParas: any[] = [];

        for (const cmd of commands) {
            const baseAnchor = cmd.anchor.replace(/-R\d+(?:-C\d+)?$/, '');
            if (!map.has(baseAnchor)) continue;

            try {
                await executeSingleCommand(cmd, map, insertionTail, dummyParas);
                applied.push(cmd);
            } catch (e: any) {
                failed.push({ command: cmd, reason: e.message });
            }
        }

        // 统一删除所有的隔离段落
        for (const p of dummyParas) {
            try {
                p.Range.Delete();
            } catch { }
        }

        // focus 命令不需要强制重绘
        if (failed.length === 0 && !applied.some(c => c.action === 'focus')) {
            await forceRepaint(applied, map);
        }
    } catch (e: any) {
        const optimizeCmd = (c: ICommand) => {
            return { action: c.action, anchor: c.anchor } as ICommand;
        };
        return {
            success: false,
            message: e.message,
            applied: applied.map(optimizeCmd),
            failed: failed.map(f => ({ ...f, command: optimizeCmd(f.command) })),
        };
    }

    const isSuccess = failed.length === 0;
    const optimizeCmd = (c: ICommand) => {
        if (c.action === 'get_style') {
            return { action: c.action, anchor: c.anchor, style: c.style } as ICommand;
        }
        return { action: c.action, anchor: c.anchor } as ICommand;
    };

    const getStyleCommands = applied.filter(c => c.action === 'get_style').map(optimizeCmd);

    // 在 getStyleCommands 附近，加上 ensure_bookmark 结果的透传
    const bookmarkResults = applied
        .filter(c => c.action === 'ensure_bookmark')
        .map(c => ({
            action: c.action,
            anchor: c.anchor,
            bookmarkName: (c as any).bookmarkName,
            existed: (c as any).existed,
        }));

    return {
        success: isSuccess,
        message: `Applied ${applied.length}/${commands.length} commands`,
        applied: isSuccess ? [...getStyleCommands, ...bookmarkResults] : applied.map(optimizeCmd),
        failed: failed.map(f => ({ ...f, command: optimizeCmd(f.command) })),
    };
}

// ─────────────────────────────────────────────
// 类型工具
// ─────────────────────────────────────────────

type ResolvedEntry =
    | { type: 'paragraph'; obj: any }
    | { type: 'table'; obj: any }
    | { type: 'document_start'; doc: any };

type ResolvedMap = Map<string, ResolvedEntry>;

function getParaEntry(map: ResolvedMap, anchor: string): any {
    const entry = map.get(anchor);
    if (!entry) throw new Error(`${anchor} not found`);
    if (entry.type !== 'paragraph') throw new Error(`${anchor} is not a paragraph,it's ${entry.type}`);
    return entry.obj;
}

function getTableEntry(map: ResolvedMap, anchor: string): any {
    const entry = map.get(anchor);
    if (!entry) throw new Error(`${anchor} not found`);
    if (entry.type !== 'table') throw new Error(`${anchor} is not a table,it's ${entry.type}`);
    return entry.obj;
}

// ─────────────────────────────────────────────
// 样式工具
// ─────────────────────────────────────────────

function loadParaStyle(para: any): Partial<WordStyleConfig> {
    return buildRawStyleFromParagraph(para);
}

function loadCellStyle(table: any, row = 1, col = 1): Partial<WordStyleConfig> | null {
    try {
        const cell = table.Cell(row, col);
        const paras = cell.Range.Paragraphs;
        if (paras.Count > 0) {
            return buildRawStyleFromParagraph(paras.Item(1));
        }
    } catch {
        // fall through
    }
    return null;
}

/**
 * 取单元格（逻辑列）内全部段落：内部完成 逻辑列→物理列 映射。
 * 逻辑列为 [MERGE:V] 延续格时抛错，避免静默写错列。
 * WPS 的 Cell() 是 1-indexed（行、列均为 1 起）。
 */
function getCellParagraphsWps(
    table: any,
    tableIdx: number,
    row: number,
    logicalCol: number,
    anchorLabel: string,
): any[] {
    const doc = window.Application.ActiveDocument;
    const ooxml = doc.Content.WordOpenXML;

    const physicalCol = resolveLogicalToPhysicalCol(ooxml, tableIdx, row, logicalCol);
    if (physicalCol === -1) {
        throw new Error(
            `Logical col ${logicalCol} in ${anchorLabel} is a merged cell ([MERGE:V]), cannot access`
        );
    }

    // WPS Cell() 是 1-indexed
    const cell = table.Cell(row + 1, physicalCol + 1);
    const paras = cell.Range.Paragraphs;

    const out: any[] = [];
    for (let i = 1; i <= paras.Count; i++) {
        out.push(paras.Item(i));
    }
    if (out.length === 0) {
        throw new Error(`No paragraph found in ${anchorLabel}`);
    }
    return out;
}

/**
 * 把精细样式属性 patch 到单个 WPS 段落（apply_style 的 props 部分，
 * 正文段落与单元格段落共用）
 */
function applyStylePropsToWpsParagraph(para: any, p: NonNullable<Extract<ICommand, { action: 'apply_style' }>['props']>): void {
    const font = para.Range.Font;
    const fmt = para.Format;

    if (p.fontFamily !== undefined) font.Name = p.fontFamily;
    if (p.fontSize !== undefined) font.Size = p.fontSize;
    if (p.bold !== undefined) font.Bold = p.bold ? 1 : 0;
    if (p.italic !== undefined) font.Italic = p.italic ? 1 : 0;
    if (p.underline !== undefined) font.Underline = p.underline ? 1 : 0;

    // WPS 颜色：#rrggbb → BGR 整数
    if (p.color !== undefined) {
        const hex = p.color.replace('#', '');
        if (hex.length === 6) {
            const r = parseInt(hex.slice(0, 2), 16);
            const g = parseInt(hex.slice(2, 4), 16);
            const b = parseInt(hex.slice(4, 6), 16);
            font.Color = r | (g << 8) | (b << 16);
        }
    }

    if (p.alignment !== undefined) {
        const MAP: Record<string, number> = {
            start: 0,   // wdAlignParagraphLeft
            center: 1,  // wdAlignParagraphCenter
            end: 2,     // wdAlignParagraphRight
            both: 3,    // wdAlignParagraphJustify
        };
        fmt.Alignment = MAP[p.alignment] ?? 0;
    }

    if (p.spaceBefore !== undefined) fmt.SpaceBefore = p.spaceBefore;
    if (p.spaceAfter !== undefined) fmt.SpaceAfter = p.spaceAfter;
    if (p.firstLineIndent !== undefined) fmt.FirstLineIndent = p.firstLineIndent;
    if (p.leftIndent !== undefined) fmt.LeftIndent = p.leftIndent;
    if (p.rightIndent !== undefined) fmt.RightIndent = p.rightIndent;

    if (p.lineSpacing !== undefined) {
        // 任意倍数：用 Multiple 规则
        fmt.LineSpacingRule = 5;            // wdLineSpaceMultiple
        fmt.LineSpacing = window.Application.LinesToPoints(p.lineSpacing); // WPS 实测：1倍≈12，2倍≈24
    }
}

// ─────────────────────────────────────────────
// 工具函数：从 OOXML 中查找段落已有的书签名
// ─────────────────────────────────────────────

/**
 * 扫描 OOXML，返回第 paragraphIndex（0-based）个 body 直属 w:p 段落上已有的书签名
 * 找不到返回 null
 */
function findExistingBookmarkInParagraph(ooxml: string, paragraphIndex: number): string | null {
    const doc = new DOMParser().parseFromString(ooxml, 'application/xml');
    const bodyEl = doc.getElementsByTagNameNS(
        'http://schemas.openxmlformats.org/wordprocessingml/2006/main', 'body'
    )[0];
    if (!bodyEl) return null;

    let paraIdx = 0;
    for (const child of Array.from(bodyEl.children)) {
        const tag = child.localName;
        if (tag === 'p') {
            if (paraIdx === paragraphIndex) {
                const marks = child.getElementsByTagNameNS(
                    'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
                    'bookmarkStart'
                );
                for (let i = 0; i < marks.length; i++) {
                    const name = marks[i].getAttribute('w:name');
                    if (name && !name.startsWith('_GoBack')) return name;
                }
                return null;
            }
            paraIdx++;
        } else if (tag === 'sdt') {
            const sdtContent = Array.from(child.children).find(c => c.localName === 'sdtContent');
            if (sdtContent) {
                for (const c of Array.from(sdtContent.children)) {
                    if (c.localName === 'p') paraIdx++;
                }
            }
        }
    }
    return null;
}

/**
 * 扫描 OOXML，找到文档内已用的最大 w:bookmarkStart w:id，
 * 用于生成不冲突的新 ID
 */
function findMaxBookmarkId(ooxml: string): number {
    const matches = ooxml.match(/w:id="(\d+)"/g) ?? [];
    let max = 0;
    for (const m of matches) {
        const n = parseInt(m.replace(/\D/g, ''), 10);
        if (n > max) max = n;
    }
    return max;
}

/**
 * 在段落 OOXML 的第一个 w:r 之前注入 bookmarkStart/End
 * 保持段落原有 pPr 和所有 run 不变
 */
function injectBookmarkIntoParagraphOoxml(
    paraOoxml: string,
    bookmarkId: number,
    bookmarkName: string
): string {
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const doc = new DOMParser().parseFromString(paraOoxml, 'application/xml');

    const pNodes = doc.getElementsByTagNameNS(W, 'p');
    if (pNodes.length === 0) return paraOoxml;

    const p = pNodes[0];

    const bmStart = doc.createElementNS(W, 'w:bookmarkStart');
    bmStart.setAttribute('w:id', String(bookmarkId));
    bmStart.setAttribute('w:name', bookmarkName);

    const bmEnd = doc.createElementNS(W, 'w:bookmarkEnd');
    bmEnd.setAttribute('w:id', String(bookmarkId));

    const firstRun = p.getElementsByTagNameNS(W, 'r')[0];
    const runs = Array.from(p.getElementsByTagNameNS(W, 'r'));
    const lastRun = runs[runs.length - 1];

    if (firstRun) {
        // bookmarkStart 插在第一个 run 之前
        p.insertBefore(bmStart, firstRun);
        // bookmarkEnd 插在最后一个 run 之后
        if (lastRun.nextSibling) {
            p.insertBefore(bmEnd, lastRun.nextSibling);
        } else {
            p.appendChild(bmEnd);
        }
    } else {
        // 空段落：两者都追加到末尾
        p.appendChild(bmStart);
        p.appendChild(bmEnd);
    }

    return new XMLSerializer().serializeToString(doc);
}

// ─────────────────────────────────────────────
// 各指令实现
// ─────────────────────────────────────────────

async function cmdReplaceText(
    cmd: Extract<ICommand, { action: 'replace_text' }>,
    map: ResolvedMap,
    dummyParas: any[]
): Promise<void> {
    const para = getParaEntry(map, cmd.anchor);
    const rawStyle = loadParaStyle(para);
    const style = mergeStyleWithFallback(rawStyle);
    const ooxmls = await markdownToWordOOXML(cmd.new_text || '', style);

    const range = para.Range;
    const document = range.Document;

    // ── 确保非修订模式：读取当前状态，临时关闭，执行后恢复 ──
    const originalTrackRevisions = document.TrackRevisions;

    // 仅当当前开着修订跟踪时才关闭，避免多余写入
    if (originalTrackRevisions) {
        document.TrackRevisions = false;
    }

    try {
        if (ooxmls?.length > 0) {
            // 先用第一个 OOXML 替换段落内容
            range.InsertXML(ooxmls[0].ooxml);
            let currentPos = range.End;

            // 后续的 OOXML 插入到段落之后
            for (let i = 1; i < ooxmls.length; i++) {
                // 插入隔离空白段落
                const sepRange = document.Range(currentPos, currentPos);
                sepRange.InsertAfter('\r');
                try {
                    const sepPara = document.Range(currentPos, sepRange.End).Paragraphs.Item(1);
                    dummyParas.push(sepPara);
                } catch { }
                currentPos = sepRange.End;

                const nextRange = document.Range(currentPos, currentPos);
                nextRange.InsertXML(ooxmls[i].ooxml);
                currentPos = nextRange.End;
            }
        } else {
            range.Text = cmd.new_text || '';
        }
    } finally {
        // 恢复原有修订跟踪状态
        if (originalTrackRevisions) {
            document.TrackRevisions = true;
        }
    }
}

const ROLE_TO_BUILTIN: Record<string, string> = {
    h1: '标题 1', h2: '标题 2', h3: '标题 3',
    h4: '标题 4', h5: '标题 5', h6: '标题 6',
    title: '标题', subtitle: '副标题',
    body: '正文',
    list_bullet: 'List Bullet',
    list_number: 'List Number',
};

async function cmdApplyStyle(
    cmd: Extract<ICommand, { action: 'apply_style' }>,
    map: ResolvedMap,
): Promise<void> {
    // ── 单元格锚点（T1-R0-C2）：对该单元格内所有段落应用样式 ──
    const cellInfo = parseCellAnchor(cmd.anchor);
    let paras: any[];
    if (cellInfo) {
        const table = getTableEntry(map, cellInfo.table);
        paras = getCellParagraphsWps(table, cellInfo.tableIdx, cellInfo.row, cellInfo.col, cmd.anchor);
    } else {
        paras = [getParaEntry(map, cmd.anchor)];
    }

    for (const para of paras) {
        // 第一步：应用内置样式基线（重置大部分格式）
        if (cmd.role) {
            const builtinName = ROLE_TO_BUILTIN[cmd.role];
            if (builtinName) {
                para.Style = builtinName;
            }
        }

        // 第二步：精细属性覆盖（patch，仅改传入字段）
        if (cmd.props) {
            applyStylePropsToWpsParagraph(para, cmd.props);
        }
    }
}

/**
 * §0 专用：在文档最前面插入内容。
 * 取文档第一个段落的 Start 位置，在其 before 插入；若文档为空则用 Content.Start。
 */
async function cmdInsertAtDocumentStart(
    cmd: Extract<ICommand, { action: 'insert_element' }>,
    doc: any,
    insertionTail: Map<string, number>,
    dummyParas: any[]
): Promise<void> {
    const wordStyle = STYLE_TAG_TO_WORD[cmd.style] ?? cmd.style;
    const style = mergeStyleWithFallback(null);
    const ooxmls = await markdownToWordOOXML(cmd.text || '', style);

    const tailPos = insertionTail.get(cmd.anchor);

    // 已有之前插入的尾部位置，链式追加
    if (tailPos !== undefined) {
        let insertPos = tailPos;
        if (ooxmls?.length > 0) {
            for (const item of ooxmls) {
                const insertRange = doc.Range(insertPos, insertPos);
                insertRange.InsertXML(item.ooxml);
                insertPos = insertRange.End;

                const sepRange = doc.Range(insertPos, insertPos);
                sepRange.InsertAfter('\r');
                try {
                    const sepPara = doc.Range(insertPos, sepRange.End).Paragraphs.Item(1);
                    dummyParas.push(sepPara);
                } catch { }
                insertPos = sepRange.End;
            }
        } else {
            const insertRange = doc.Range(insertPos, insertPos);
            insertRange.InsertAfter(cmd.text || '');
            insertRange.InsertAfter('\r');
            try {
                const newPara = doc.Range(insertPos, insertRange.End).Paragraphs.Item(1);
                newPara.Style = wordStyle;
            } catch { }
            insertPos = insertRange.End;

            const sepRange = doc.Range(insertPos, insertPos);
            sepRange.InsertAfter('\r');
            try {
                const sepPara = doc.Range(insertPos, sepRange.End).Paragraphs.Item(1);
                dummyParas.push(sepPara);
            } catch { }
            insertPos = sepRange.End;
        }
        insertionTail.set(cmd.anchor, insertPos);
        return;
    }

    // 首次插入：定位到文档起始位置
    const content = doc.Content;
    // 文档有内容时 Start 即是第一个字符前；文档为空时也适用
    const startPos: number = content.Start;

    let insertPos = startPos;
    if (ooxmls?.length > 0) {
        for (const item of ooxmls) {
            const insertRange = doc.Range(insertPos, insertPos);
            insertRange.InsertXML(item.ooxml);
            // InsertXML 会把内容插在 insertPos 之前，End 仍指向后面
            // 为了正确追踪位置，取 insertRange.End
            insertPos = insertRange.End;

            const sepRange = doc.Range(insertPos, insertPos);
            sepRange.InsertAfter('\r');
            try {
                const sepPara = doc.Range(insertPos, sepRange.End).Paragraphs.Item(1);
                dummyParas.push(sepPara);
            } catch { }
            insertPos = sepRange.End;
        }
    } else {
        const insertRange = doc.Range(insertPos, insertPos);
        // 先插文字再插换行，保证顺序正确
        insertRange.InsertBefore(cmd.text || '\r');
        const newPara = doc.Range(startPos, insertRange.End).Paragraphs.Item(1);
        try { newPara.Style = wordStyle; } catch { }
        insertPos = insertRange.End;

        const sepRange = doc.Range(insertPos, insertPos);
        sepRange.InsertAfter('\r');
        try {
            const sepPara = doc.Range(insertPos, sepRange.End).Paragraphs.Item(1);
            dummyParas.push(sepPara);
        } catch { }
        insertPos = sepRange.End;
    }
    insertionTail.set(cmd.anchor, insertPos);
}

async function cmdInsertAfter(
    cmd: Extract<ICommand, { action: 'insert_element' }>,
    map: ResolvedMap,
    insertionTail: Map<string, number>,
    dummyParas: any[]
): Promise<void> {
    const entry = map.get(cmd.anchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);

    // ── §0：插入文档开头 ────────────────────────────────
    if (entry.type === 'document_start') {
        return cmdInsertAtDocumentStart(cmd, entry.doc, insertionTail, dummyParas);
    }

    const wordStyle = STYLE_TAG_TO_WORD[cmd.style] ?? cmd.style;
    const rawStyle = entry.type === 'paragraph'
        ? loadParaStyle(entry.obj)
        : loadCellStyle(entry.obj);
    const style = mergeStyleWithFallback(rawStyle);
    const ooxmls = await markdownToWordOOXML(cmd.text || '', style);

    const range = entry.obj.Range;
    const document = range.Document;

    const tailPos = insertionTail.get(cmd.anchor);
    const isBefore = cmd.position === 'before';

    if (entry.type === 'paragraph') {
        if (tailPos !== undefined) {
            // 链式追加路径（已有之前插入的内容）
            let insertPos = tailPos;
            if (ooxmls?.length > 0) {
                for (const item of ooxmls) {
                    const insRange = document.Range(insertPos, insertPos);
                    insRange.InsertXML(item.ooxml);
                    insertPos = insRange.End;

                    const sepRange = document.Range(insertPos, insertPos);
                    sepRange.InsertAfter('\r');
                    try {
                        const sepPara = document.Range(insertPos, sepRange.End).Paragraphs.Item(1);
                        dummyParas.push(sepPara);
                    } catch { }
                    insertPos = sepRange.End;
                }
                insertionTail.set(cmd.anchor, insertPos);
            } else {
                const insRange = document.Range(insertPos, insertPos);
                insRange.InsertAfter(cmd.text || '');
                const textEnd = insRange.End;
                insRange.InsertAfter('\r');
                try {
                    const newPara = document.Range(insertPos, textEnd).Paragraphs.Item(1);
                    newPara.Style = wordStyle;
                } catch { }
                insertPos = insRange.End;

                const sepRange = document.Range(insertPos, insertPos);
                sepRange.InsertAfter('\r');
                try {
                    const sepPara = document.Range(insertPos, sepRange.End).Paragraphs.Item(1);
                    dummyParas.push(sepPara);
                } catch { }
                insertPos = sepRange.End;
                insertionTail.set(cmd.anchor, insertPos);
            }
            return;
        }

        // ── 首次插入：检查紧接的下一个元素是否是表格 ────
        const doc = window.Application.ActiveDocument;
        let nextIsTable = false;
        let adjacentTableIndex = -1;

        try {
            const tableCount = doc.Tables.Count;
            for (let ti = 1; ti <= tableCount; ti++) {
                const tbl = doc.Tables.Item(ti);
                if (!isBefore && tbl.Range.Start === range.End) {
                    nextIsTable = true;
                    adjacentTableIndex = ti - 1;
                    break;
                }
                if (isBefore && tbl.Range.End === range.Start) {
                    nextIsTable = true;
                    adjacentTableIndex = ti - 1;
                    break;
                }
            }
        } catch { }

        if (nextIsTable) {
            // 局部插入失败，降级到全文档 OOXML 替换
            try {
                const docOoxml = doc.Content.WordOpenXML;
                const newOoxml = await insertParagraphsBeforeTableInOoxml(
                    docOoxml,
                    adjacentTableIndex,
                    ooxmls,
                    cmd.text || '',
                    wordStyle,
                    isBefore,
                );
                doc.Content.InsertXML(newOoxml);
                await restoreFocusToTable(adjacentTableIndex);
                return;
            } catch (e) {
                console.warn('[cmdInsertAfter] OOXML path failed, falling back:', e);
            }
        }

        // ── 普通路径（不紧挨表格）────────────────────────
        const bufferStart = isBefore ? range.Start : range.End;
        const bufferRange = document.Range(bufferStart, bufferStart);
        bufferRange.InsertAfter('\r');
        // ✅ 修复：buffer 段落本身是空段落，必须加入 dummyParas 等待清除
        const bufferPara = document.Range(bufferStart, bufferRange.End).Paragraphs.Item(1);
        dummyParas.push(bufferPara);

        let currentEnd: number;
        if (ooxmls?.length > 0) {
            // ✅ 修复：在 bufferPara.Range.End（段落标记前）处插入，
            // InsertXML 会在 buffer 段落之后新建段落，而不是追加到 buffer 内
            const safeInsertPos = bufferPara.Range.End;
            const safeRange = document.Range(safeInsertPos, safeInsertPos);
            safeRange.InsertXML(ooxmls[0].ooxml);
            currentEnd = safeRange.End;

            for (let i = 1; i < ooxmls.length; i++) {
                const sepRange = document.Range(currentEnd, currentEnd);
                sepRange.InsertAfter('\r');
                try {
                    const sepPara = document.Range(currentEnd, sepRange.End).Paragraphs.Item(1);
                    dummyParas.push(sepPara);
                } catch { }
                currentEnd = sepRange.End;

                const nextRange = document.Range(currentEnd, currentEnd);
                nextRange.InsertXML(ooxmls[i].ooxml);
                currentEnd = nextRange.End;
            }
        } else {
            // 纯文本：直接写入 buffer 段落，不额外新建
            // buffer 已在 dummyParas，所以这里新建一个真正的段落
            const textRange = document.Range(bufferPara.Range.End, bufferPara.Range.End);
            textRange.InsertAfter(cmd.text || '');
            const textEnd = textRange.End;
            try {
                const newPara = document.Range(bufferPara.Range.End, textEnd).Paragraphs.Item(1);
                newPara.Style = wordStyle;
            } catch { }
            currentEnd = textRange.End;
        }

        // ✅ 不再额外追加 sep 段落，insertionTail 指向 currentEnd 即可
        insertionTail.set(cmd.anchor, currentEnd);

    } else {
        // ── table 类型 ────────────────────────────────────
        if (isBefore && tailPos === undefined) {
            try {
                const doc = window.Application.ActiveDocument;
                const tableCount = doc.Tables.Count;
                let adjacentTableIndex = -1;
                for (let ti = 1; ti <= tableCount; ti++) {
                    const tbl = doc.Tables.Item(ti);
                    if (tbl.Range.Start === range.Start) {
                        adjacentTableIndex = ti - 1;
                        break;
                    }
                }
                if (adjacentTableIndex >= 0) {
                    const docOoxml = doc.Content.WordOpenXML;
                    const newOoxml = await insertParagraphsBeforeTableInOoxml(
                        docOoxml,
                        adjacentTableIndex,
                        ooxmls,
                        cmd.text || '',
                        wordStyle,
                        true,
                    );
                    doc.Content.InsertXML(newOoxml);
                    await restoreFocusToTable(adjacentTableIndex);
                    return;
                }
            } catch (e) {
                console.warn('[cmdInsertAfter] table before OOXML path failed, falling back:', e);
            }
        }

        let insertPos: number;
        if (tailPos !== undefined) {
            insertPos = tailPos;
        } else {
            insertPos = isBefore ? range.Start : range.End;
        }

        if (ooxmls?.length > 0) {
            for (const item of ooxmls) {
                const insertRange = document.Range(insertPos, insertPos);
                insertRange.InsertXML(item.ooxml);
                insertPos = insertRange.End;

                const sepRange = document.Range(insertPos, insertPos);
                sepRange.InsertAfter('\r');
                try {
                    const sepPara = document.Range(insertPos, sepRange.End).Paragraphs.Item(1);
                    dummyParas.push(sepPara);
                } catch { }
                insertPos = sepRange.End;
            }
            insertionTail.set(cmd.anchor, insertPos);
        } else {
            const insertRange = document.Range(insertPos, insertPos);
            insertRange.InsertAfter(cmd.text || '');
            const textEnd = insertRange.End;
            insertRange.InsertAfter('\r');
            try {
                const newPara = document.Range(insertPos, textEnd).Paragraphs.Item(1);
                newPara.Style = wordStyle;
            } catch { }
            insertPos = insertRange.End;

            const sepRange = document.Range(insertPos, insertPos);
            sepRange.InsertAfter('\r');
            try {
                const sepPara = document.Range(insertPos, sepRange.End).Paragraphs.Item(1);
                dummyParas.push(sepPara);
            } catch { }
            insertPos = sepRange.End;
            insertionTail.set(cmd.anchor, insertPos);
        }
    }
}

// ─────────────────────────────────────────────
// 局部插入：在表格前插入新段落
// ─────────────────────────────────────────────

async function insertBeforeTableByLocalRange(
    doc: any,
    tableIndex0Based: number,
    ooxmls: { ooxml: string }[],
    plainText: string,
    wordStyle: string,
): Promise<boolean> {
    try {
        const tbl = doc.Tables.Item(tableIndex0Based + 1);
        const tblStart = tbl.Range.Start;

        // 找到紧挨表格前面的 body 直属段落
        const allParaCount = doc.Paragraphs.Count;
        let prevPara: any = null;
        for (let i = allParaCount; i >= 1; i--) {
            const p = doc.Paragraphs.Item(i);
            try {
                const inTable = p.Range.Information(12);
                if (!inTable && p.Range.End <= tblStart) {
                    prevPara = p;
                    break;
                }
            } catch {
                if (p.Range.End <= tblStart) {
                    prevPara = p;
                    break;
                }
            }
        }

        if (!prevPara) return false;

        // ✅ 修复：在 prevPara.Range.End 处插入（段落标记位置）
        // WPS 在此处 InsertXML 会新建段落插在表格前，而不是追加到段落内容
        const insertPos = prevPara.Range.End;
        const insertRange = doc.Range(insertPos, insertPos);

        if (ooxmls?.length > 0) {
            for (const item of ooxmls) {
                insertRange.InsertXML(item.ooxml);
            }
        } else {
            insertRange.InsertAfter('\r');
            const newParaRange = doc.Range(insertPos, insertRange.End);
            try {
                const newPara = newParaRange.Paragraphs.Item(1);
                newPara.Range.Text = plainText;
                newPara.Style = wordStyle;
            } catch { }
        }

        await restoreFocusToTable(tableIndex0Based);
        return true;
    } catch (e) {
        console.warn('[insertBeforeTableByLocalRange] failed:', e);
        return false;
    }
}

// ─────────────────────────────────────────────
// 全文档 OOXML 替换后恢复焦点
// ─────────────────────────────────────────────

async function restoreFocusToTable(tableIndex0Based: number): Promise<void> {
    try {
        await new Promise(resolve => setTimeout(resolve, 1000));
        const doc = window.Application.ActiveDocument;
        const tbl = doc.Tables.Item(tableIndex0Based + 1);
        const range = tbl.Range;
        range.Collapse(1);
        range.Select();
    } catch (e) {
        console.warn('[restoreFocusToTable] failed:', e);
    }
}

// ─────────────────────────────────────────────
// 全文档 OOXML 操作：在指定表格前注入段落（降级路径）
// ─────────────────────────────────────────────

async function insertParagraphsBeforeTableInOoxml(
    docOoxml: string,
    tableIndex: number,
    ooxmls: { ooxml: string }[],
    plainText: string,
    wordStyle: string,
    isBefore: boolean,
): Promise<string> {
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const PKG = 'http://schemas.microsoft.com/office/2006/xmlPackage';

    const doc = new DOMParser().parseFromString(docOoxml, 'application/xml');

    let body: Element | null = null;
    const parts = doc.getElementsByTagNameNS(PKG, 'part');
    for (let i = 0; i < parts.length; i++) {
        const name = parts[i].getAttribute('pkg:name') ?? '';
        if (name === '/word/document.xml') {
            const xmlData = parts[i].getElementsByTagNameNS(PKG, 'xmlData')[0];
            if (xmlData) {
                const wDoc = xmlData.getElementsByTagNameNS(W, 'document')[0];
                if (wDoc) {
                    body = wDoc.getElementsByTagNameNS(W, 'body')[0] ?? null;
                }
            }
            break;
        }
    }
    if (!body) {
        const wDoc = doc.getElementsByTagNameNS(W, 'document')[0];
        if (wDoc) body = wDoc.getElementsByTagNameNS(W, 'body')[0] ?? null;
    }
    if (!body) throw new Error('Cannot find w:body in OOXML');

    let tblCount = 0;
    let targetTbl: Element | null = null;
    for (const child of Array.from(body.childNodes)) {
        if ((child as Element).localName === 'tbl') {
            if (tblCount === tableIndex) {
                targetTbl = child as Element;
                break;
            }
            tblCount++;
        }
    }
    if (!targetTbl) throw new Error(`Table ${tableIndex} not found in body`);

    const nodesToInsert: Element[] = [];

    if (ooxmls?.length > 0) {
        for (const item of ooxmls) {
            const frag = new DOMParser().parseFromString(item.ooxml, 'application/xml');
            let paragraphs: Element[] = [];

            const fragParts = frag.getElementsByTagNameNS(PKG, 'part');
            if (fragParts.length > 0) {
                for (let i = 0; i < fragParts.length; i++) {
                    const pName = fragParts[i].getAttribute('pkg:name') ?? '';
                    if (pName === '/word/document.xml') {
                        const xd = fragParts[i].getElementsByTagNameNS(PKG, 'xmlData')[0];
                        if (xd) {
                            const wb = xd.getElementsByTagNameNS(W, 'body')[0];
                            if (wb) {
                                paragraphs = Array.from(wb.childNodes)
                                    .filter(n => (n as Element).localName === 'p') as Element[];
                            }
                        }
                        break;
                    }
                }
            }

            if (paragraphs.length === 0) {
                const wBody = frag.getElementsByTagNameNS(W, 'body')[0];
                if (wBody) {
                    paragraphs = Array.from(wBody.childNodes)
                        .filter(n => (n as Element).localName === 'p') as Element[];
                } else {
                    const wP = frag.getElementsByTagNameNS(W, 'p')[0];
                    if (wP) paragraphs = [wP];
                }
            }

            for (const p of paragraphs) {
                nodesToInsert.push(doc.importNode(p, true));
            }
        }
    } else {
        const p = doc.createElementNS(W, 'w:p');
        const pPr = doc.createElementNS(W, 'w:pPr');
        const pStyle = doc.createElementNS(W, 'w:pStyle');
        pStyle.setAttribute('w:val', wordStyle);
        pPr.appendChild(pStyle);
        p.appendChild(pPr);
        const r = doc.createElementNS(W, 'w:r');
        const t = doc.createElementNS(W, 'w:t');
        t.textContent = plainText;
        r.appendChild(t);
        p.appendChild(r);
        nodesToInsert.push(p);
    }

    for (const node of nodesToInsert) {
        body.insertBefore(node, targetTbl);
    }

    return new XMLSerializer().serializeToString(doc);
}

async function cmdDelete(
    cmd: Extract<ICommand, { action: 'delete' }>,
    map: ResolvedMap,
): Promise<void> {
    const entry = map.get(cmd.anchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);
    if (entry.type === 'document_start') throw new Error(`Cannot delete §0 (document start)`);
    entry.obj.Range.Delete();
}

/**
 * 检测文本是否包含公式（LaTeX 数学公式模式）
 */
function containsFormula(text: string): boolean {
    const formulaPatterns = [
        /\$\$[\s\S]*?\$\$/,
        /\$[^\$\n]+?\$/,
        /\\[\[\{][\s\S]*?\\[\]\}]/,
        /\\begin\{equation\}[\s\S]*?\\end\{equation\}/,
        /\\begin\{align\*?\}[\s\S]*?\\end\{align\*?\}/,
        /\\(frac|sum|int|prod|lim|sqrt|sin|cos|tan|exp|log|ln|limsup|liminf|max|min|sup|inf|det|dim|ker|deg|rank|tr|pr)\b/,
        /\\(alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|upsilon|phi|chi|psi|omega)\b/,
        /\\(cdot|times|div|pm|mp|leq|geq|neq|approx|equiv|sim|simeq|propto|parallel|perp|in|notin|subset|subseteq|supset|supseteq|cup|cap|setminus|emptyset)\b/,
        /\\(left|right|big|Big|bigg|Bigg|bigl|Bigl|biggl|Biggl|bigr|Bigr|biggr|Biggr)[\[\(\{]/,
        /\\[^a-zA-Z][\s\S]*?\\[^a-zA-Z]/,
    ];

    return formulaPatterns.some(pattern => pattern.test(text));
}

/**
 * 从 OOXML 中解析指定表格、指定行的逻辑列 → 物理列映射
 * 返回 physicalCol（传给 table.Cell 的第二个参数）
 * 返回 -1 表示该逻辑列是 [MERGE:V]（纵向合并延续格，不可写）
 *
 * 所有 getElementsByTagNameNS 改为只查直接子节点，
 * 避免递归命中嵌套表格的 tblGrid/tcPr/gridSpan/vMerge。
 */
function resolveLogicalToPhysicalCol(
    ooxml: string,
    tableIndex: number,
    rowIndex: number,
    logicalCol: number,
): number {
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const doc = new DOMParser().parseFromString(ooxml, 'application/xml');

    function directChild(parent: Node, localName: string): Element | undefined {
        for (const n of Array.from(parent.childNodes)) {
            if ((n as Element).localName === localName) return n as Element;
        }
        return undefined;
    }

    function directChildren(parent: Node, localName: string): Element[] {
        return Array.from(parent.childNodes).filter(
            n => (n as Element).localName === localName
        ) as Element[];
    }

    const allTbls = Array.from(doc.getElementsByTagNameNS(W, 'tbl'));
    const topTbls = allTbls.filter(t => {
        let p = t.parentNode;
        while (p) {
            if ((p as Element).localName === 'tc') return false;
            p = p.parentNode;
        }
        return true;
    });

    const tbl = topTbls[tableIndex];
    if (!tbl) return 0;

    const tblGrid = directChild(tbl, 'tblGrid');
    const totalCols = tblGrid ? directChildren(tblGrid, 'gridCol').length : 16;
    const rows = directChildren(tbl, 'tr');

    // physIdx 在 WPS 中的含义：
    // vMerge 延续格不占 physIdx（Cell() 跳过它们）
    // vMerge restart / 普通格 才占 physIdx
    for (let r = 0; r <= rowIndex && r < rows.length; r++) {
        const cells = directChildren(rows[r], 'tc');

        let logCol = 0;
        let physIdx = 0;
        const logicalToPhysical: Map<number, number> = new Map();
        const vMergeCols: Set<number> = new Set();

        for (const cell of cells) {
            if (logCol >= totalCols) break;

            const tcPr = directChild(cell, 'tcPr');
            const gridSpanNode = tcPr ? directChild(tcPr, 'gridSpan') : undefined;
            const colSpan = gridSpanNode
                ? Math.max(1, parseInt(gridSpanNode.getAttribute('w:val') ?? '1', 10) || 1)
                : 1;

            const vMergeNode = tcPr ? directChild(tcPr, 'vMerge') : undefined;
            const vMergeVal = vMergeNode?.getAttribute('w:val');
            const isVMergeContinue = vMergeNode !== undefined && vMergeVal !== 'restart';

            if (isVMergeContinue) {
                if (r === rowIndex) {
                    for (let dc = 0; dc < colSpan; dc++) vMergeCols.add(logCol + dc);
                }
                // physIdx 不增加
            } else {
                if (r === rowIndex) {
                    for (let dc = 0; dc < colSpan; dc++) {
                        logicalToPhysical.set(logCol + dc, physIdx);
                    }
                }
                physIdx++;
            }

            logCol += colSpan;
        }

        if (r === rowIndex) {
            if (vMergeCols.has(logicalCol)) return -1;
            return logicalToPhysical.get(logicalCol) ?? 0;
        }
    }

    return 0;
}

async function cmdAddComment(
    cmd: Extract<ICommand, { action: 'add_comment' }>,
    map: ResolvedMap,
): Promise<void> {
    const doc = window.Application.ActiveDocument;

    // 在给定 Range 上搜索 cmd.text，命中即对首个匹配插入批注并返回 true；未命中返回 false。
    // 注意：WPS/VBA 语义下 Find.Execute 成功会把执行 Find 的 Range 收缩为命中文本，
    // 因此必须对 range 的副本执行搜索，命中后用副本加批注，不污染原 range。
    const tryCommentOnRange = (range: any): boolean => {
        // 检查批注内容是否包含公式：包含公式时无法精确搜索，直接对整段加批注
        if (containsFormula(cmd.text)) {
            doc.Comments.Add(range, cmd.comment);
            return true;
        }
        const searchRange = doc.Range(range.Start, range.End);
        const find = searchRange.Find;
        find.ClearFormatting();
        find.Forward = true;
        find.MatchCase = false;
        find.MatchWholeWord = false;
        const found = find.Execute(cmd.text);
        if (found) {
            // Execute 成功后 searchRange 已收缩为命中文本
            doc.Comments.Add(searchRange, cmd.comment);
            return true;
        }
        return false;
    };

    // ── 表格单元格（T1-R0-C2）/ 行（T1-R0）锚点 ──────────────
    // 注意：ResolvedMap 的键是去掉 -R/-C 后缀的基础锚点（T1），解析为 table 条目，
    // 因此这里不能直接 getParaEntry，需先解析行列再取单元格内段落搜索。
    const cellInfo = parseCellAnchor(cmd.anchor);
    const legacyRow = cellInfo ? null : cmd.anchor.match(/^T(\d+)-R(\d+)$/);

    if (cellInfo || legacyRow) {
        const baseAnchor = cmd.anchor.replace(/-R\d+(?:-C\d+)?$/, '');
        const table = getTableEntry(map, baseAnchor);
        const rowIndex = cellInfo ? cellInfo.row : parseInt(legacyRow![2], 10);
        let paras: any[];

        if (cellInfo) {
            // 单元格锚点：复用 getCellParagraphsWps（内部处理逻辑列→物理列映射与合并单元格，
            // Cell() 1-indexed 转换）
            paras = getCellParagraphsWps(
                table, cellInfo.tableIdx, cellInfo.row, cellInfo.col, cmd.anchor
            );
        } else {
            // 行锚点（旧格式 T1-R0）：优先用 Rows.Item(row+1).Range 一次取整行所有段落；
            // 失败时降级为按列循环 Cell(row+1, c) 收集（try/catch 跳过合并/越界格）。
            // WPS Rows.Item / Cell 均为 1-indexed。
            paras = [];
            try {
                const rowParas = table.Rows.Item(rowIndex + 1).Range.Paragraphs;
                for (let i = 1; i <= rowParas.Count; i++) {
                    paras.push(rowParas.Item(i));
                }
            } catch {
                let colCount = 0;
                try { colCount = table.Columns.Count; } catch { colCount = 0; }
                for (let c = 1; c <= colCount; c++) {
                    try {
                        const cell = table.Cell(rowIndex + 1, c);
                        const cellParas = cell.Range.Paragraphs;
                        for (let i = 1; i <= cellParas.Count; i++) {
                            paras.push(cellParas.Item(i));
                        }
                    } catch {
                        // 合并延续格或越界列：跳过
                    }
                }
            }
            if (paras.length === 0) throw new Error(`No paragraph found in ${cmd.anchor}`);
        }

        // 逐段搜索，首个命中即加批注
        for (const para of paras) {
            if (tryCommentOnRange(para.Range)) {
                return;
            }
        }
        // 未找到精确匹配：回退对单元格/行内首个段落整段加批注（与段落锚点行为一致）
        doc.Comments.Add(paras[0].Range, cmd.comment);
        return;
    }

    // ── 段落锚点（§N）：原逻辑 ──────────────────────────
    const para = getParaEntry(map, cmd.anchor);
    if (!tryCommentOnRange(para.Range)) {
        // 未找到精确匹配，对整个段落添加批注
        doc.Comments.Add(para.Range, cmd.comment);
    }
}

async function cmdReplaceCell(
    cmd: Extract<ICommand, { action: 'replace_cell' }>,
    map: ResolvedMap,
    dummyParas: any[]
): Promise<void> {
    // 新写法：T1-R0-C2（行列都在锚点内）；旧写法：T1-R0 + cmd.col
    const cellInfo = parseCellAnchor(cmd.anchor);
    const legacy = cmd.anchor.match(/^T(\d+)-R(\d+)$/);
    if (!cellInfo && !legacy) throw new Error(`Invalid cell anchor: ${cmd.anchor}`);
    const tableIdx = cellInfo ? cellInfo.tableIdx : parseInt(legacy![1], 10) - 1;
    const rowIndex = cellInfo ? cellInfo.row : parseInt(legacy![2], 10);
    const logicalCol = cellInfo ? cellInfo.col : cmd.col;

    const table = getTableEntry(map, cellInfo ? cellInfo.table : `T${legacy![1]}`);

    // ── 读取 OOXML，计算逻辑列 → 物理列映射 ──────────────
    const doc = window.Application.ActiveDocument;
    const ooxml = doc.Content.WordOpenXML;          // WPS 等价于 body.getOoxml()

    const physicalCol = resolveLogicalToPhysicalCol(
        ooxml, tableIdx, rowIndex, logicalCol
    );

    if (physicalCol === -1) {
        throw new Error(
            `Logical col ${logicalCol} in T${tableIdx + 1}-R${rowIndex} is a merged cell ([MERGE:V]), cannot write`
        );
    }

    // WPS Cell() 是 1-indexed
    const cell = table.Cell(rowIndex + 1, physicalCol + 1);
    const cellRange = cell.Range;
    const document = cellRange.Document;

    // 获取单元格内第一个段落的样式
    let rawStyle: Partial<WordStyleConfig> | null = null;
    try {
        const paras = cellRange.Paragraphs;
        if (paras.Count > 0) {
            rawStyle = buildRawStyleFromParagraph(paras.Item(1));
        }
    } catch {
        // stay null
    }

    const style = mergeStyleWithFallback(rawStyle);
    const ooxmls = await markdownToWordOOXML(cmd.new_text || '', style);

    if (ooxmls?.length > 0) {
        // 用第一个 OOXML 替换单元格内容
        cellRange.InsertXML(ooxmls[0].ooxml);
        let currentPos = cellRange.End;

        for (let i = 1; i < ooxmls.length; i++) {
            // 插入隔离空白段落
            const sepRange = document.Range(currentPos, currentPos);
            sepRange.InsertAfter('\r');
            try {
                const sepPara = document.Range(currentPos, sepRange.End).Paragraphs.Item(1);
                dummyParas.push(sepPara);
            } catch { }
            currentPos = sepRange.End;

            const nextRange = document.Range(currentPos, currentPos);
            nextRange.InsertXML(ooxmls[i].ooxml);
            currentPos = nextRange.End;
        }
    } else {
        // 纯文本替换
        cellRange.Text = cmd.new_text || '';
    }
}

// ─────────────────────────────────────────────
// ensure_bookmark 实现
// ─────────────────────────────────────────────

async function cmdEnsureBookmark(
    cmd: Extract<ICommand, { action: 'ensure_bookmark' }>,
    map: ResolvedMap,
): Promise<void> {
    const entry = map.get(cmd.anchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);
    if (entry.type !== 'paragraph') throw new Error(`${cmd.anchor} is a ${entry.type}, cannot add bookmark`);
    // if (entry.type === 'document_start') throw new Error(`Cannot add bookmark to §0`);

    const para = entry.obj;

    // ── 读取 OOXML，检查是否已有书签 ────────────────────
    const doc = window.Application.ActiveDocument;
    const ooxmlResult = doc.Content.WordOpenXML;

    const resolved = resolveAnchor(cmd.anchor);
    if (resolved.type !== 'paragraph') throw new Error(`Cannot add bookmark to non-paragraph`);
    const existing = findExistingBookmarkInParagraph(ooxmlResult, resolved.index);

    if (existing) {
        // 已有书签，把书签名写回 cmd 供调用方读取
        cmd.bookmarkName = existing;
        cmd.existed = true;
        return;
    }

    // ── 生成不冲突的书签 ID 和名称 ──────────────────────
    const newId = findMaxBookmarkId(ooxmlResult) + 1;
    const bookmarkName = cmd.bookmarkName ?? `_Ref_${cmd.anchor.replace('§', '')}`;

    // ── 正确实现：读取段落 OOXML → 注入书签 → replace ──
    const paraRange = para.Range;
    const paraOoxmlResult = paraRange.WordOpenXML;

    const injected = injectBookmarkIntoParagraphOoxml(
        paraOoxmlResult,
        newId,
        bookmarkName
    );

    paraRange.InsertXML(injected);

    cmd.bookmarkName = bookmarkName;
    cmd.existed = false;
}

async function cmdGetStyle(
    cmd: Extract<ICommand, { action: 'get_style' }>,
    map: ResolvedMap,
): Promise<void> {
    // ── 单元格锚点（T1-R0-C2）：读取单元格内首个段落的有效样式 ──
    const cellInfo = parseCellAnchor(cmd.anchor);
    if (cellInfo) {
        const table = getTableEntry(map, cellInfo.table);
        const paras = getCellParagraphsWps(table, cellInfo.tableIdx, cellInfo.row, cellInfo.col, cmd.anchor);
        cmd.style = buildRawStyleFromParagraph(paras[0]) as WordStyleConfig;
        return;
    }

    const entry = map.get(cmd.anchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);
    if (entry.type === 'document_start') {
        cmd.style = undefined;
        return;
    }
    const rawStyle = entry.type === 'paragraph'
        ? loadParaStyle(entry.obj)
        : loadCellStyle(entry.obj, 1, 1);
    if (rawStyle) {
        cmd.style = rawStyle as WordStyleConfig;
    } else {
        cmd.style = undefined;
    }
}

async function cmdFocusWithRef(
    cmd: Extract<ICommand, { action: 'focus' }>,
    map: ResolvedMap,
): Promise<void> {
    // Strip row suffix to get base anchor for map lookup (map keys are "T1" not "T1-R0")
    const baseAnchor = cmd.anchor.replace(/-R\d+(?:-C\d+)?$/, '');
    const entry = map.get(baseAnchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);

    const doc = window.Application.ActiveDocument;
    let range: any;

    if (entry.type === 'document_start') {
        range = doc.Range(doc.Content.Start, doc.Content.Start);
    } else if (entry.type === 'table') {
        // ── 单元格级 / 行级 focus ──────────────────────────
        // 新写法：T1-R0-C2（列号在锚点内）；旧写法：T1-R0 + cmd.col
        const cellInfo = parseCellAnchor(cmd.anchor);
        const rowMatch = cellInfo ? null : cmd.anchor.match(/^T\d+-R(\d+)$/);
        if (cellInfo || rowMatch) {
            const rowIndex = cellInfo ? cellInfo.row : parseInt(rowMatch![1], 10);
            let logicalCol: number | undefined;
            if (cellInfo) {
                logicalCol = cellInfo.col;
            } else if (cmd.col !== undefined) {
                logicalCol = cmd.col;
            }

            if (logicalCol !== undefined) {
                // ── 聚焦单元格：需要 OOXML 做 logical→physical 列映射 ──
                const ooxml = doc.Content.WordOpenXML;
                const tableIdx = cellInfo ? cellInfo.tableIdx : parseInt(cmd.anchor.match(/^T(\d+)/)![1], 10) - 1;
                const physicalCol = resolveLogicalToPhysicalCol(
                    ooxml, tableIdx, rowIndex, logicalCol
                );
                if (physicalCol === -1) {
                    throw new Error(
                        `Column ${logicalCol} in ${cmd.anchor} is a merged cell ([MERGE:V]), cannot focus`
                    );
                }
                // WPS Cell() is 1-indexed
                range = entry.obj.Cell(rowIndex + 1, physicalCol + 1).Range;
            } else {
                // ── 聚焦整行：定位到该行第一个可访问单元格 ──
                range = entry.obj.Cell(rowIndex + 1, 1).Range;
            }
        } else {
            // ── 聚焦整表（无 -R 后缀）──
            range = entry.obj.Range;
        }
    } else {
        range = entry.obj.Range;
    }

    // 将光标移动到 range 末尾（对应 Office JS 的 SelectionMode.end）
    range.Select();

    // 先选择段落，然后在1秒以后，取消选择
    await new Promise(resolve => setTimeout(resolve, 1000));
    range.Collapse(1); // 0 = wdCollapseEnd
    range.Select();
}

async function cmdInsertPageBreak(
    cmd: Extract<ICommand, { action: 'insert_page_break' }>,
    map: ResolvedMap,
): Promise<void> {
    const entry = map.get(cmd.anchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);
    if (entry.type !== 'paragraph') throw new Error(`${cmd.anchor} is not a paragraph, it's ${entry.type}`);

    const range = entry.obj.Range;
    const document = range.Document;

    // Insert page break before or after the paragraph
    const pos = cmd.position === 'before' ? range.Start : range.End;
    const insertRange = document.Range(pos, pos);
    insertRange.InsertBreak(7); // wdPageBreak = 7
}

// ─────────────────────────────────────────────
// insert_toc 实现
// ─────────────────────────────────────────────

function escapeXml(str: string): string {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

/**
 * 生成 TOC 域代码 OOXML (Flat OPC 格式)
 * 标准 Word TOC 域：{ TOC \o "1-3" \h \z \u }
 *   \o "1-3"  → 使用内置 Heading 样式 1~3 级
 *   \h        → 超链接跳转
 *   \z        → Web 视图下隐藏制表符和页码
 *   \u        → 使用段落大纲级别
 */
function buildTocOoxml(minLevel = 1, maxLevel = 3, title?: string): string {
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

    const tocSwitch = `\\o "${minLevel}-${maxLevel}" \\h \\z \\u`;

    // 目录域代码段落
    const tocFieldXml = `
<w:p xmlns:w="${W}">
  <w:pPr>
    <w:pStyle w:val="TOC1"/>
  </w:pPr>
  <w:r>
    <w:fldChar w:fldCharType="begin" w:dirty="true"/>
  </w:r>
  <w:r>
    <w:instrText xml:space="preserve"> TOC ${tocSwitch} </w:instrText>
  </w:r>
  <w:r>
    <w:fldChar w:fldCharType="separate"/>
  </w:r>
  <w:r>
    <w:t>（打开文档后请右键目录 → 更新域）</w:t>
  </w:r>
  <w:r>
    <w:fldChar w:fldCharType="end"/>
  </w:r>
</w:p>`.trim();

    // 可选的目录标题段落
    const titleXml = title !== undefined && title !== ''
        ? `<w:p xmlns:w="${W}">
             <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
             <w:r><w:t>${escapeXml(title)}</w:t></w:r>
           </w:p>`
        : '';

    return `<pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">
  <pkg:part pkg:name="/_rels/.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml">
    <pkg:xmlData><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
    </Relationships></pkg:xmlData>
  </pkg:part>
  <pkg:part pkg:name="/word/document.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml">
    <pkg:xmlData>
      <w:document xmlns:w="${W}">
        <w:body>
          ${titleXml}
          ${tocFieldXml}
        </w:body>
      </w:document>
    </pkg:xmlData>
  </pkg:part>
</pkg:package>`;
}

async function cmdInsertChart(
    cmd: Extract<ICommand, { action: 'insert_chart' }>,
    map: ResolvedMap,
    insertionTail: Map<string, number>,
    dummyParas: any[],
): Promise<void> {
    const entry = map.get(cmd.anchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);

    const chartOoxml = buildWordChartFlatOpc({
        kind: cmd.chart_kind,
        data: {
            title: cmd.title,
            categories: cmd.categories,
            series: cmd.series,
        },
    });

    const doc = window.Application.ActiveDocument;
    const position = cmd.position === 'before' ? 'before' : 'after';
    const tailPos = insertionTail.get(cmd.anchor);
    const effectivePosition = tailPos !== undefined ? 'after' : position;

    const insertChartAtPos = (insertPos: number, document: any) => {
        const bufferRange = document.Range(insertPos, insertPos);
        bufferRange.InsertAfter('\r');
        const bufferStart = insertPos;
        const bufferPara = document.Range(bufferStart, bufferRange.End).Paragraphs.Item(1);
        dummyParas.push(bufferPara);

        const safeRange = document.Range(bufferPara.Range.End, bufferPara.Range.End);
        safeRange.InsertXML(chartOoxml);

        const sepRange = document.Range(safeRange.End, safeRange.End);
        sepRange.InsertAfter('\r');
        try {
            const sepPara = document.Range(safeRange.End, sepRange.End).Paragraphs.Item(1);
            dummyParas.push(sepPara);
        } catch { /* ignore */ }
        return sepRange.End;
    };

    if (entry.type === 'document_start') {
        const startPos: number = doc.Content.Start;
        const tail = insertChartAtPos(startPos, doc);
        insertionTail.set(cmd.anchor, tail);
        return;
    }

    const range = entry.obj.Range;
    const document = range.Document;

    let insertPos: number;
    if (tailPos !== undefined) {
        insertPos = tailPos;
    } else if (effectivePosition === 'before') {
        insertPos = range.Start;
    } else {
        insertPos = range.End;
    }

    const tail = insertChartAtPos(insertPos, document);
    insertionTail.set(cmd.anchor, tail);
}

async function cmdInsertToc(
    cmd: Extract<ICommand, { action: 'insert_toc' }>,
    map: ResolvedMap,
    insertionTail: Map<string, number>,
    dummyParas: any[],
): Promise<void> {
    const entry = map.get(cmd.anchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);

    const tocOoxml = buildTocOoxml(
        cmd.min_level ?? 1,
        cmd.max_level ?? 3,
        cmd.title,
    );

    const doc = window.Application.ActiveDocument;

    if (entry.type === 'document_start') {
        // ── §0：插入文档开头 ────────────────────────────────
        const content = doc.Content;
        const startPos: number = content.Start;

        const insertRange = doc.Range(startPos, startPos);
        insertRange.InsertXML(tocOoxml);
    } else if (entry.type === 'paragraph') {
        const tailPos = insertionTail.get(cmd.anchor);
        const range = entry.obj.Range;
        const document = range.Document;

        let insertPos: number;
        if (tailPos !== undefined) {
            insertPos = tailPos;
        } else {
            insertPos = range.End;
        }

        const insRange = document.Range(insertPos, insertPos);
        insRange.InsertXML(tocOoxml);

        const sepRange = document.Range(insRange.End, insRange.End);
        sepRange.InsertAfter('\r');
        try {
            const sepPara = document.Range(insRange.End, sepRange.End).Paragraphs.Item(1);
            dummyParas.push(sepPara);
        } catch { }
        insertionTail.set(cmd.anchor, sepRange.End);
    } else {
        // table anchor
        const tailPos = insertionTail.get(cmd.anchor);
        const range = entry.obj.Range;
        const document = range.Document;

        let insertPos: number;
        if (tailPos !== undefined) {
            insertPos = tailPos;
        } else {
            insertPos = range.End;
        }

        const insRange = document.Range(insertPos, insertPos);
        insRange.InsertXML(tocOoxml);

        const sepRange = document.Range(insRange.End, insRange.End);
        sepRange.InsertAfter('\r');
        try {
            const sepPara = document.Range(insRange.End, sepRange.End).Paragraphs.Item(1);
            dummyParas.push(sepPara);
        } catch { }
        insertionTail.set(cmd.anchor, sepRange.End);
    }
}

async function cmdSetPageLayout(
    cmd: Extract<ICommand, { action: 'set_page_layout' }>,
): Promise<void> {
    const doc = window.Application.ActiveDocument;
    const pageSetup = doc.PageSetup;

    if (cmd.orientation) {
        // wdOrientPortrait = 0, wdOrientLandscape = 1
        pageSetup.Orientation = cmd.orientation === 'landscape' ? 1 : 0;
    }

    // WPS expects margins in points.
    if (cmd.margin_top !== undefined) pageSetup.TopMargin = cmd.margin_top;
    if (cmd.margin_bottom !== undefined) pageSetup.BottomMargin = cmd.margin_bottom;
    if (cmd.margin_left !== undefined) pageSetup.LeftMargin = cmd.margin_left;
    if (cmd.margin_right !== undefined) pageSetup.RightMargin = cmd.margin_right;

    if (cmd.paper_size) {
        const sizeMap: Record<string, number> = {
            'A3': 6, // wdPaperA3
            'A4': 7, // wdPaperA4
            'A5': 8, // wdPaperA5
            'B4': 9, // wdPaperB4
            'B5': 10, // wdPaperB5
            'Letter': 2, // wdPaperLetter
            'Legal': 4, // wdPaperLegal
            'Tabloid': 3, // wdPaperTabloid
            'Executive': 5, // wdPaperExecutive
        };
        const sizeStr = cmd.paper_size.charAt(0).toUpperCase() + cmd.paper_size.slice(1).toLowerCase();
        const normalizedSize = cmd.paper_size.toUpperCase();

        if (sizeMap[normalizedSize] !== undefined) {
            pageSetup.PaperSize = sizeMap[normalizedSize];
        } else if (sizeMap[sizeStr] !== undefined) {
            pageSetup.PaperSize = sizeMap[sizeStr];
        }
    }
}

// ─────────────────────────────────────────────
// 分发入口
// ─────────────────────────────────────────────

async function executeSingleCommand(
    cmd: ICommand,
    map: ResolvedMap,
    insertionTail?: Map<string, number>,
    dummyParas?: any[]
): Promise<void> {
    window.Application.ScreenUpdating = false;
    try {
        switch (cmd.action) {
            case 'replace_text': return cmdReplaceText(cmd, map, dummyParas ?? []);
            case 'apply_style': return cmdApplyStyle(cmd as any, map);
            case 'insert_element': return cmdInsertAfter(cmd, map, insertionTail ?? new Map(), dummyParas ?? []);
            case 'delete': return cmdDelete(cmd, map);
            case 'replace_cell': return cmdReplaceCell(cmd, map, dummyParas ?? []);
            case 'add_comment': return cmdAddComment(cmd, map);
            case 'get_style': return cmdGetStyle(cmd as Extract<ICommand, { action: 'get_style' }>, map);
            case 'ensure_bookmark': return cmdEnsureBookmark(cmd as Extract<ICommand, { action: 'ensure_bookmark' }>, map);
            case 'focus': return cmdFocusWithRef(cmd as Extract<ICommand, { action: 'focus' }>, map);
            case 'insert_page_break': return cmdInsertPageBreak(cmd as Extract<ICommand, { action: 'insert_page_break' }>, map);
            case 'set_page_layout': return cmdSetPageLayout(cmd as Extract<ICommand, { action: 'set_page_layout' }>);
            case 'insert_toc': return cmdInsertToc(
                cmd as Extract<ICommand, { action: 'insert_toc' }>,
                map,
                insertionTail ?? new Map(),
                dummyParas ?? [],
            );
            case 'insert_chart': return cmdInsertChart(
                cmd as Extract<ICommand, { action: 'insert_chart' }>,
                map,
                insertionTail ?? new Map(),
                dummyParas ?? [],
            );
            default: throw new Error(`Unknown action: ${(cmd as any).action}`);
        }
    } finally {
        window.Application.ScreenUpdating = true;
    }

}