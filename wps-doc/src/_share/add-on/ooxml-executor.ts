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
 */
function anchorToIndex(anchor: string): number {
    const n = parseInt(anchor.replace('§', ''), 10);
    if (isNaN(n) || n < 1) throw new Error(`Invalid anchor: ${anchor}`);
    return n - 1;
}

/**
 * 展开多 anchor 命令："§1,§3,§5" → 三条相同操作的独立命令
 * anchor 中的空白会被忽略，单 anchor 直接返回原命令（零拷贝）
 */
function expandCommands(commands: ICommand[]): ICommand[] {
    const out: ICommand[] = [];
    for (const cmd of commands) {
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
 */
function parseBodyBlocks(xml: string): BlockInfo[] {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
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
            } catch {}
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

    return {
        success: isSuccess,
        message: `Applied ${applied.length}/${commands.length} commands`,
        applied: isSuccess ? getStyleCommands : applied.map(optimizeCmd),
        failed: failed.map(f => ({ ...f, command: optimizeCmd(f.command) })),
    };
}

// ─────────────────────────────────────────────
// 类型工具
// ─────────────────────────────────────────────

type ResolvedEntry =
    | { type: 'paragraph'; obj: any }
    | { type: 'table'; obj: any };

type ResolvedMap = Map<string, ResolvedEntry>;

function getParaEntry(map: ResolvedMap, anchor: string): any {
    const entry = map.get(anchor);
    if (!entry) throw new Error(`${anchor} not found`);
    if (entry.type !== 'paragraph') throw new Error(`${anchor} is not a paragraph`);
    return entry.obj;
}

function getTableEntry(map: ResolvedMap, anchor: string): any {
    const entry = map.get(anchor);
    if (!entry) throw new Error(`${anchor} not found`);
    if (entry.type !== 'table') throw new Error(`${anchor} is not a table`);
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

    let range = para.Range;
    if (ooxmls?.length > 0) {
        // 先用第一个 OOXML 替换段落内容
        range.InsertXML(ooxmls[0].ooxml);
        let currentPos = range.End;

        // 后续的 OOXML 插入到段落之后
        for (let i = 1; i < ooxmls.length; i++) {
            const insertRange = range.Document.Range(currentPos, currentPos);
            // 插入隔离段落
            insertRange.InsertAfter('\r');
            const sepPara = range.Document.Range(currentPos, insertRange.End).Paragraphs.Item(1);
            dummyParas.push(sepPara);
            currentPos = insertRange.End;

            const nextRange = range.Document.Range(currentPos, currentPos);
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
            // WPS lineSpacing 单位是磅，p.lineSpacing 是倍数（如 1.5 倍）
            // 需要将倍数 × 字体大小（磅）转回磅值
            // WPS 中单倍行距约等于字体大小 × 1，但实际使用 LineSpacingRule = wdLineSpaceExactly(4) 时直接设置磅值
            // 这里用字号估算：lineSpacing(pt) = lineSpacing(倍) × fontSize(pt)
            const fontSize = font.Size ?? (p.fontSize ?? 12);
            fmt.LineSpacingRule = 4; // wdLineSpaceAtLeast = 0，避免覆盖规则
            fmt.LineSpacing = p.lineSpacing * fontSize;
        }
    }
}

async function cmdInsertAfter(
    cmd: Extract<ICommand, { action: 'insert_after' }>,
    map: ResolvedMap,
    insertionTail: Map<string, number>,
    dummyParas: any[]
): Promise<void> {
    const entry = map.get(cmd.anchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);

    const wordStyle = STYLE_TAG_TO_WORD[cmd.style] ?? cmd.style;
    const rawStyle = entry.type === 'paragraph'
        ? loadParaStyle(entry.obj)
        : loadCellStyle(entry.obj);
    const style = mergeStyleWithFallback(rawStyle);
    const ooxmls = await markdownToWordOOXML(cmd.text || '', style);

    const range = entry.obj.Range;
    const tailPos = insertionTail.get(cmd.anchor);
    let insertPos = tailPos ?? range.End;

    if (ooxmls?.length > 0) {
        for (const item of ooxmls) {
            const insertRange = range.Document.Range(insertPos, insertPos);
            insertRange.InsertXML(item.ooxml);
            insertPos = insertRange.End;

            // 插入隔离空白段落
            const sepRange = range.Document.Range(insertPos, insertPos);
            sepRange.InsertAfter('\r');
            try {
                const sepPara = range.Document.Range(insertPos, sepRange.End).Paragraphs.Item(1);
                dummyParas.push(sepPara);
            } catch {}
            insertPos = sepRange.End;
        }
        insertionTail.set(cmd.anchor, insertPos);
    } else {
        // 纯文本插入：在段落/表格之后插入新段落
        const insertRange = range.Document.Range(insertPos, insertPos);
        insertRange.InsertAfter('\r');
        insertRange.InsertAfter(cmd.text || '');
        // 设置新段落样式
        try {
            const newPara = range.Document.Range(insertPos, insertRange.End).Paragraphs.Item(1);
            newPara.Style = wordStyle;
        } catch {
            // 样式设置失败时忽略
        }
        insertPos = insertRange.End;

        // 插入隔离空白段落
        const sepRange = range.Document.Range(insertPos, insertPos);
        sepRange.InsertAfter('\r');
        try {
            const sepPara = range.Document.Range(insertPos, sepRange.End).Paragraphs.Item(1);
            dummyParas.push(sepPara);
        } catch {}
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
    entry.obj.Range.Delete();
}

/**
 * 检测文本是否包含公式（LaTeX 数学公式模式）
 */
function containsFormula(text: string): boolean {
    // 检测常见数学公式模式
    const formulaPatterns = [
        /\$\$[\s\S]*?\$\$/,  // 块级公式 $$...$$
        /\$[^\$\n]+?\$/,     // 行内公式 $...$
        /\\[\[\{][\s\S]*?\\[\]\}]/, // \[...\] 或 \{...\}
        /\\begin\{equation\}[\s\S]*?\\end\{equation\}/, // LaTeX equation 环境
        /\\begin\{align\*?\}[\s\S]*?\\end\{align\*?\}/, // LaTeX align 环境
        /\\(frac|sum|int|prod|lim|sqrt|sin|cos|tan|exp|log|ln|limsup|liminf|max|min|sup|inf|det|dim|ker|deg|rank|tr|pr)\b/, // 常见数学运算命令
        /\\(alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|upsilon|phi|chi|psi|omega)\b/, // 希腊字母
        /\\(cdot|times|div|pm|mp|leq|geq|neq|approx|equiv|sim|simeq|propto|parallel|perp|in|notin|subset|subseteq|supset|supseteq|cup|cap|setminus|emptyset)\b/, // 数学符号
        /\\(left|right|big|Big|bigg|Bigg|bigl|Bigl|biggl|Biggl|bigr|Bigr|biggr|Biggr)[\[\(\{]/, // 括号前缀
        /\\[^a-zA-Z][\s\S]*?\\[^a-zA-Z]/, // 任意成对的反斜杠标记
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
    console.log(`Comment contains formula: ${commentContainsFormula}`);
    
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
    // 但 col 也需要 +1（如果原始是 0-indexed）
    const cell = table.Cell(rowIndex + 1, cmd.col + 1);
    const cellRange = cell.Range;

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
            const insertRange = cell.Range.Document.Range(currentPos, currentPos);
            // 插入隔离段落
            insertRange.InsertAfter('\r');
            try {
                const sepPara = cell.Range.Document.Range(currentPos, insertRange.End).Paragraphs.Item(1);
                dummyParas.push(sepPara);
            } catch {}
            currentPos = insertRange.End;

            const nextRange = cell.Range.Document.Range(currentPos, currentPos);
            nextRange.InsertXML(ooxmls[i].ooxml);
            currentPos = nextRange.End;
        }
    } else {
        // 纯文本替换
        cellRange.Text = cmd.new_text || '';
    }
}

async function cmdGetStyle(
    cmd: Extract<ICommand, { action: 'get_style' }>,
    map: ResolvedMap,
): Promise<void> {
    const entry = map.get(cmd.anchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);
    const rawStyle = entry.type === 'paragraph'
        ? loadParaStyle(entry.obj)
        : loadCellStyle(entry.obj, 1, 1);
    if (rawStyle) {
        cmd.style = rawStyle as WordStyleConfig;
    } else {
        cmd.style = undefined;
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
    switch (cmd.action) {
        case 'replace_text': return cmdReplaceText(cmd, map, dummyParas ?? []);
        case 'apply_style': return cmdApplyStyle(cmd as any, map);
        case 'insert_after': return cmdInsertAfter(cmd, map, insertionTail ?? new Map(), dummyParas ?? []);
        case 'delete': return cmdDelete(cmd, map);
        case 'replace_cell': return cmdReplaceCell(cmd, map, dummyParas ?? []);
        case 'add_comment': return cmdAddComment(cmd, map);
        case 'get_style': return cmdGetStyle(cmd as Extract<ICommand, { action: 'get_style' }>, map);
        default: throw new Error(`Unknown action: ${(cmd as any).action}`);
    }
}
