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
 * §N → 0-based 索引
 * "§3" → 2
 * "§0" → -1  (sentinel: insert before everything / into empty doc)
 */
function anchorToIndex(anchor: string): number {
    const n = parseInt(anchor.replace('§', ''), 10);
    if (isNaN(n) || n < 0) throw new Error(`Invalid anchor: ${anchor}`);
    if (n === 0) return -1; // sentinel for "before everything"
    return n - 1;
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


type BlockInfo =
    | { type: 'paragraph'; paraIndex: number }   // body 直属段落，在 paragraphs 中的序号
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
            // 表格内段落 tableNestingLevel > 0，已被 directParas 过滤，无需计入 paraIndex
        } else if (tag === 'sdt') {
            // SDT（如目录）内的段落会出现在 body.paragraphs 且 tableNestingLevel === 0
            // 不产生 block（converter 也跳过 sdt），但需要计入 paraIndex 偏移
            // 否则 directParas[block.paraIndex] 会取到 SDT 内的段落而非正文段落
            const sdtContent = Array.from(child.children)
                .find(c => c.localName === 'sdtContent');
            if (sdtContent) {
                for (const c of Array.from(sdtContent.children)) {
                    if (c.localName === 'p') paraIndex++;
                }
            }
        }
        // sectPr、commentRangeEnd 等跳过
    }
    return blocks;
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
 * 读取当前 Word 文档，返回锚点格式文本
 * 每次操作前调用，§N 始终反映当前文档状态
 */
export async function readDocument(): Promise<string> {
    const doc = window.Application.ActiveDocument;
    const range = doc.Content;
    const xml = range.WordOpenXML;

    const converter = new OOXMLConverter();
    const anchored = await converter.convertFromXml(xml, { imageMode: 'skip' });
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
            const baseAnchor = lastNonDelete.anchor.replace(/-R\d+$/, '');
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


export async function executeCommands(commands: ICommand[]): Promise<ICommandResult> {
    // 展开多 anchor 命令（如 "§1,§3" → 两条独立命令）
    commands = expandCommands(commands);

    const applied: ICommand[] = [];
    const failed: Array<{ command: ICommand; reason: string }> = [];

    try {
        const doc = window.Application.ActiveDocument;
        const xml = doc.Content.WordOpenXML;
        const blocks = parseBodyBlocks(xml);

        // ── 收集 body 直属段落（排除表格内段落）──────────
        // WPS 的 Paragraphs 包含所有段落（含表格内），
        // 需要筛选 body 直属段落
        const allParaCount = doc.Paragraphs.Count;
        const directParas: any[] = [];
        for (let i = 1; i <= allParaCount; i++) {
            const p = doc.Paragraphs.Item(i);
            try {
                // wdWithInTable = 12, 返回 true/false
                const inTable = p.Range.Information(12);
                if (!inTable) {
                    directParas.push(p);
                }
            } catch {
                // 如果获取信息失败，假设不在表格中
                directParas.push(p);
            }
        }

        // ── 构建 ResolvedMap ──────────────────────────────
        const map: ResolvedMap = new Map();

        for (const cmd of commands) {
            const baseAnchor = cmd.anchor.replace(/-R\d+$/, '');
            if (map.has(baseAnchor)) continue;

            const idx = anchorToIndex(baseAnchor);

            // ── §0：文档开头（空文档或插入最前面）──────────
            if (idx === -1) {
                map.set(baseAnchor, { type: 'document_start', doc });
                continue;
            }

            if (idx >= blocks.length) {
                failed.push({ command: cmd, reason: `${baseAnchor} out of range (${blocks.length} blocks)` });
                continue;
            }

            const block = blocks[idx];
            if (block.type === 'paragraph') {
                const obj = directParas[block.paraIndex];
                if (!obj) {
                    failed.push({ command: cmd, reason: `${baseAnchor} paragraph not found` });
                    continue;
                }
                map.set(baseAnchor, { type: 'paragraph', obj });
            } else {
                // WPS Tables 是 1-indexed
                const tableObj = doc.Tables.Item(block.tableIndex + 1);
                if (!tableObj) {
                    failed.push({ command: cmd, reason: `${baseAnchor} table not found` });
                    continue;
                }
                map.set(baseAnchor, { type: 'table', obj: tableObj });
            }
        }

        // ── 逐条执行 ──────────────────────────────────────
        const insertionTail: Map<string, number> = new Map();
        const dummyParas: any[] = [];

        for (const cmd of commands) {
            const baseAnchor = cmd.anchor.replace(/-R\d+$/, '');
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

        await forceRepaint(applied, map);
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

// ─────────────────────────────────────────────
// 工具函数：从 OOXML 中查找段落已有的书签名
// ─────────────────────────────────────────────

/**
 * 扫描 OOXML，返回第 blockIndex（0-based）个直属 w:p 段落上已有的书签名
 * 找不到返回 null
 */
function findExistingBookmarkInBlock(ooxml: string, blockIndex: number): string | null {
    const doc = new DOMParser().parseFromString(ooxml, 'application/xml');
    const bodyEl = doc.getElementsByTagNameNS(
        'http://schemas.openxmlformats.org/wordprocessingml/2006/main', 'body'
    )[0];
    if (!bodyEl) return null;

    let idx = 0;
    for (const child of Array.from(bodyEl.children)) {
        const tag = child.localName;
        if (tag === 'p') {
            if (idx === blockIndex) {
                // 在这个段落里找 w:bookmarkStart
                const marks = child.getElementsByTagNameNS(
                    'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
                    'bookmarkStart'
                );
                for (let i = 0; i < marks.length; i++) {
                    const name = marks[i].getAttribute('w:name');
                    // 过滤掉 Word 内部的匿名书签（_GoBack 等）
                    if (name && !name.startsWith('_GoBack')) return name;
                }
                return null;
            }
            idx++;
        } else if (tag === 'tbl') {
            if (idx === blockIndex) return null; // 表格不支持书签
            idx++;
        } else if (tag === 'sdt') {
            const sdtContent = Array.from(child.children).find(c => c.localName === 'sdtContent');
            if (sdtContent) {
                for (const c of Array.from(sdtContent.children)) {
                    if (c.localName === 'p') idx++;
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
    const para = getParaEntry(map, cmd.anchor);

    // 第一步：应用内置样式基线（重置大部分格式）
    if (cmd.role) {
        const builtinName = ROLE_TO_BUILTIN[cmd.role];
        if (builtinName) {
            para.Style = builtinName;
        }
    }

    // 第二步：精细属性覆盖（patch，仅改传入字段）
    if (cmd.props) {
        const p = cmd.props;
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
            // if (p.lineSpacing === 1.0) {
            //     fmt.LineSpacingRule = 1; // wdLineSpaceSingle
            //     fmt.LineSpacing = 1;
            // } else if (p.lineSpacing === 1.5) {
            //     fmt.LineSpacingRule = 3; // wdLineSpace1pt5
            //     fmt.LineSpacing = 1.5
            // } else if (p.lineSpacing === 2.0) {
            //     fmt.LineSpacingRule = 3; // wdLineSpaceDouble
            //     fmt.LineSpacing = 2;
            // } else {
            // 任意倍数：用 Multiple 规则
            fmt.LineSpacingRule = 5;            // wdLineSpaceMultiple
            fmt.LineSpacing = window.Application.LinesToPoints(p.lineSpacing); // WPS 实测：1倍≈12，2倍≈24
            // }
        }
    }
}

/**
 * §0 专用：在文档最前面插入内容。
 * 取文档第一个段落的 Start 位置，在其 before 插入；若文档为空则用 Content.Start。
 */
async function cmdInsertAtDocumentStart(
    cmd: Extract<ICommand, { action: 'insert_after' }>,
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
    cmd: Extract<ICommand, { action: 'insert_after' }>,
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

    // ── 统一用"先插空行占位，再以占位行末尾为起点"的策略 ──
    // 避免直接用 range.End 在文档末尾段落插入时越界的问题
    // （与 Office JS 版本修复策略一致）
    let insertPos: number;
    if (tailPos !== undefined) {
        insertPos = tailPos;
    } else {
        // 在段落/表格末尾插入一个占位空行，记录其末尾位置作为起点
        const anchorRange = document.Range(range.End, range.End);
        anchorRange.InsertAfter('\r');
        try {
            const anchorPara = document.Range(range.End, anchorRange.End).Paragraphs.Item(1);
            dummyParas.push(anchorPara);
        } catch { }
        insertPos = anchorRange.End;
    }

    if (ooxmls?.length > 0) {
        for (const item of ooxmls) {
            const insertRange = document.Range(insertPos, insertPos);
            insertRange.InsertXML(item.ooxml);
            insertPos = insertRange.End;

            // 插入隔离空白段落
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
        // 纯文本插入：先插文字，再插换行符，顺序不能颠倒
        const insertRange = document.Range(insertPos, insertPos);
        insertRange.InsertAfter(cmd.text || '');
        const textEnd = insertRange.End;
        insertRange.InsertAfter('\r');
        try {
            // 新段落位于文字起始到换行之间
            const newPara = document.Range(insertPos, textEnd).Paragraphs.Item(1);
            newPara.Style = wordStyle;
        } catch { }
        insertPos = insertRange.End;

        // 插入隔离空白段落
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

async function cmdAddComment(
    cmd: Extract<ICommand, { action: 'add_comment' }>,
    map: ResolvedMap,
): Promise<void> {
    const para = getParaEntry(map, cmd.anchor);
    const doc = window.Application.ActiveDocument;

    // 检查批注内容是否包含公式
    const commentContainsFormula = containsFormula(cmd.text);

    if (commentContainsFormula) {
        // 如果批注内容包含公式，则对整个段落添加批注
        const paraRange = para.Range;
        doc.Comments.Add(paraRange, cmd.comment);
    } else {
        // 如果批注内容是纯文本，则搜索并针对特定文本添加批注
        const paraRange = para.Range;

        // 搜索要标注的文本
        const find = paraRange.Find;
        find.ClearFormatting();
        find.Forward = true;
        find.MatchCase = false;
        find.MatchWholeWord = false;

        // 执行搜索
        const found = find.Execute(cmd.text);

        if (found) {
            // 找到匹配文本，添加批注
            doc.Comments.Add(paraRange, cmd.comment);
        } else {
            // 如果未找到精确匹配，对整个段落添加批注
            const wholeRange = para.Range;
            doc.Comments.Add(wholeRange, cmd.comment);
        }
    }
}

async function cmdReplaceCell(
    cmd: Extract<ICommand, { action: 'replace_cell' }>,
    map: ResolvedMap,
    dummyParas: any[]
): Promise<void> {
    const m = cmd.anchor.match(/^§(\d+)-R(\d+)$/);
    if (!m) throw new Error(`Invalid cell anchor: ${cmd.anchor}`);
    const rowIndex = parseInt(m[2], 10);

    const table = getTableEntry(map, `§${m[1]}`);
    // WPS Cell 方法是 1-indexed，rowIndex 从锚点解析出来也是从 0 开始的
    const cell = table.Cell(rowIndex + 1, cmd.col + 1);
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

    const blockIndex = anchorToIndex(cmd.anchor); // §N → N-1
    const existing = findExistingBookmarkInBlock(ooxmlResult, blockIndex);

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
    const entry = map.get(cmd.anchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);

    let range: any;

    if (entry.type === 'document_start') {
        const doc = window.Application.ActiveDocument;
        range = doc.Range(doc.Content.Start, doc.Content.Start);
    } else {
        range = entry.obj.Range;
    }

    // 将光标移动到 range 末尾（对应 Office JS 的 SelectionMode.end）
    //range.Collapse(1); // 0 = wdCollapseEnd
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

    // Insert page break after the paragraph
    const endRange = document.Range(range.End, range.End);
    endRange.InsertBreak(7); // wdPageBreak = 7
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
            case 'insert_after': return cmdInsertAfter(cmd, map, insertionTail ?? new Map(), dummyParas ?? []);
            case 'delete': return cmdDelete(cmd, map);
            case 'replace_cell': return cmdReplaceCell(cmd, map, dummyParas ?? []);
            case 'add_comment': return cmdAddComment(cmd, map);
            case 'get_style': return cmdGetStyle(cmd as Extract<ICommand, { action: 'get_style' }>, map);
            case 'ensure_bookmark': return cmdEnsureBookmark(cmd as Extract<ICommand, { action: 'ensure_bookmark' }>, map);
            case 'focus': return cmdFocusWithRef(cmd as Extract<ICommand, { action: 'focus' }>, map);
            case 'insert_page_break': return cmdInsertPageBreak(cmd as Extract<ICommand, { action: 'insert_page_break' }>, map);
            case 'set_page_layout': return cmdSetPageLayout(cmd as Extract<ICommand, { action: 'set_page_layout' }>);
            default: throw new Error(`Unknown action: ${(cmd as any).action}`);
        }
    } finally {
        window.Application.ScreenUpdating = true;
    }

}