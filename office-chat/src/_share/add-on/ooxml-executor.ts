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
 *
 * 特殊锚点:
 *   §0  → 插入文档最前面（或文档为空时插入）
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
    H1: 'Heading1',
    H2: 'Heading2',
    H3: 'Heading3',
    H4: 'Heading4',
    H5: 'Heading5',
    H6: 'Heading6',
    Title: 'Title',
    Subtitle: 'Subtitle',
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


function buildRawStyleFromParagraph(para: Word.Paragraph): Partial<WordStyleConfig> {
    const safeNum = (v: any) => {
        if (v != null && typeof v === 'number' && !isNaN(v) && v > 0) return v;
        return undefined;
    };

    const mapAlignment = (al: string): ParagraphStyle['alignment'] | undefined => {
        if (!al || al === 'mixed' || al === 'unknown') return undefined;
        if (al === 'centered') return 'center';
        if (al === 'right') return 'end';
        if (al === 'justified') return 'both';
        return 'start';
    };

    const fontSize = safeNum(para.font?.size);

    const lineSpacingInPoints = para?.lineSpacing;
    const lineSpacingInLines = (lineSpacingInPoints != null && lineSpacingInPoints > 0)
        ? Math.max(0.5, Math.min(3.0, lineSpacingInPoints / 12))
        : undefined;

    return {
        paragraph: {
            fontSize,
            fontFamily: para.font?.name || undefined,
            bold: (para.font?.bold === undefined) ? undefined : para.font.bold,
            color: para.font?.color || undefined,
            alignment: para ? mapAlignment(para.alignment) : undefined,
            spaceBefore: para ? safeNum(para.spaceBefore) : undefined,
            spaceAfter: para ? safeNum(para.spaceAfter) : undefined,
            lineSpacing: lineSpacingInLines,
            firstLineIndent: para ? safeNum(para.firstLineIndent) : undefined,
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


export async function executeCommands(commands: ICommand[]): Promise<ICommandResult> {
    // 展开多 anchor 命令（如 "§1,§3" → 两条独立命令）
    commands = expandCommands(commands);

    const applied: ICommand[] = [];
    const failed: Array<{ command: ICommand; reason: string }> = [];

    try {
        await Word.run(async (ctx) => {
            // ── 一次性解析所有锚点 ────────────────────────────
            const body = ctx.document.body;
            const ooxml = body.getOoxml();
            const paragraphs = body.paragraphs;
            const tables = body.tables;
            paragraphs.load('items');
            tables.load('items');
            await ctx.sync();

            paragraphs.items.forEach(p => p.load('tableNestingLevel'));
            await ctx.sync();

            const directParas = paragraphs.items.filter(p => p.tableNestingLevel === 0);
            const blocks = parseBodyBlocks(ooxml.value);

            // ── 构建 ResolvedMap ──────────────────────────────
            const map: ResolvedMap = new Map();

            for (const cmd of commands) {
                // replace_cell 的锚点是 §N-RX，提取基础锚点 §N
                const baseAnchor = cmd.anchor.replace(/-R\d+$/, '');
                if (map.has(baseAnchor)) continue;

                const idx = anchorToIndex(baseAnchor);

                // ── §0：文档开头（空文档或插入最前面）──────────
                if (idx === -1) {
                    map.set(baseAnchor, { type: 'document_start', body });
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
                    const obj = tables.items[block.tableIndex];
                    if (!obj) {
                        failed.push({ command: cmd, reason: `${baseAnchor} table not found` });
                        continue;
                    }
                    map.set(baseAnchor, { type: 'table', obj });
                }
            }

            // ── 逐条执行 ──────────────────────────────────────
            // insertionTail: 记录每个锚点最后一次 insert_after 插入的末尾 Range
            // 用于保证多条 insert_after 到同一锚点时，顺序正确（链式追加）
            const insertionTail: Map<string, Word.Range> = new Map();
            const dummyParas: Word.Paragraph[] = []; // 存储临时隔离段落

            for (const cmd of commands) {
                // 已在构建 map 阶段失败的跳过
                const baseAnchor = cmd.anchor.replace(/-R\d+$/, '');
                if (!map.has(baseAnchor)) continue;

                try {
                    await executeSingleCommandWithRef(ctx, cmd, map, insertionTail, dummyParas);
                    await ctx.sync();
                    applied.push(cmd);
                } catch (e: any) {
                    failed.push({ command: cmd, reason: e.message });
                }
            }

            // 执行完所有命令后，集中删除 dummy paragraphs，避免内容粘连
            for (const p of dummyParas) {
                p.delete();
            }
            await ctx.sync();
        });
    } catch (e: any) {
        // Word.run 本身抛出的异常（如文档不可用）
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
    | { type: 'paragraph'; obj: Word.Paragraph }
    | { type: 'table'; obj: Word.Table }
    | { type: 'document_start'; body: Word.Body };

type ResolvedMap = Map<string, ResolvedEntry>;

function getParaEntry(map: ResolvedMap, anchor: string): Word.Paragraph {
    const entry = map.get(anchor);
    if (!entry) throw new Error(`${anchor} not found`);
    if (entry.type !== 'paragraph') throw new Error(`${anchor} is not a paragraph,it's ${entry.type}`);
    return entry.obj;
}

function getTableEntry(map: ResolvedMap, anchor: string): Word.Table {
    const entry = map.get(anchor);
    if (!entry) throw new Error(`${anchor} not found`);
    if (entry.type !== 'table') throw new Error(`${anchor} is not a table,it's ${entry.type}`);
    return entry.obj;
}

// ─────────────────────────────────────────────
// 样式工具
// ─────────────────────────────────────────────

async function loadParaStyle(ctx: Word.RequestContext, para: Word.Paragraph): Promise<Partial<WordStyleConfig>> {
    para.load(['font/size', 'font/name', 'font/bold', 'font/color',
        'alignment', 'spaceBeforeParagraph',
        'spaceAfterParagraph', 'lineSpacing', 'lineSpacingRule',
        'firstLineIndent']);

    await ctx.sync();
    return buildRawStyleFromParagraph(para);
}

async function loadCellStyle(ctx: Word.RequestContext, table: Word.Table, row = 0, col = 0): Promise<Partial<WordStyleConfig> | null> {
    const cell = table.getCell(row, col);
    cell.load('body');
    await ctx.sync();
    const paras = cell.body.paragraphs;
    paras.load('items');
    await ctx.sync();
    const first = paras.items[0];
    if (!first) return null;
    return loadParaStyle(ctx, first);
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

async function cmdReplaceTextWithRef(
    ctx: Word.RequestContext,
    cmd: Extract<ICommand, { action: 'replace_text' }>,
    map: ResolvedMap,
    dummyParas: Word.Paragraph[],
): Promise<void> {
    const para = getParaEntry(map, cmd.anchor);
    const rawStyle = await loadParaStyle(ctx, para);
    const style = mergeStyleWithFallback(rawStyle);
    const ooxmls = await markdownToWordOOXML(cmd.new_text || '', style);

    let range = para.getRange(Word.RangeLocation.content);
    if (ooxmls?.length > 0) {
        let currentRange = range.insertOoxml(ooxmls[0].ooxml, Word.InsertLocation.replace);
        for (let i = 1; i < ooxmls.length; i++) {
            const sep = currentRange.insertParagraph('', Word.InsertLocation.after);
            dummyParas.push(sep);
            currentRange = sep.getRange(Word.RangeLocation.whole);

            currentRange = currentRange.insertOoxml(ooxmls[i].ooxml, Word.InsertLocation.after);
        }
    } else {
        range.insertText(cmd.new_text || '', Word.InsertLocation.replace);
    }
}

const ROLE_TO_BUILTIN: Record<string, string> = {
    h1: 'Heading1', h2: 'Heading2', h3: 'Heading3',
    h4: 'Heading4', h5: 'Heading5', h6: 'Heading6',
    title: 'Title', subtitle: 'Subtitle',
    body: 'Normal',
    // list_bullet 和 list_number 不能用 styleBuiltIn，需单独处理
};

const ROLE_TO_STYLE_NAME: Record<string, string> = {
    list_bullet: 'List Bullet',
    list_number: 'List Number',
};

async function cmdApplyStyleWithRef(
    ctx: Word.RequestContext,
    cmd: Extract<ICommand, { action: 'apply_style' }>,
    map: ResolvedMap,
): Promise<void> {
    const para = getParaEntry(map, cmd.anchor);

    // 第一步：应用内置样式基线（重置大部分格式）
    if (cmd.role) {
        if (ROLE_TO_BUILTIN[cmd.role]) {
            // 使用枚举内置样式
            para.styleBuiltIn = ROLE_TO_BUILTIN[cmd.role] as Word.BuiltInStyleName;
        }
    }

    // 第二步：精细属性覆盖（patch，仅改传入字段）
    if (cmd.props) {
        const p = cmd.props;

        if (p.fontFamily !== undefined) para.font.name = p.fontFamily;
        if (p.fontSize !== undefined) para.font.size = p.fontSize;
        if (p.bold !== undefined) para.font.bold = p.bold;
        if (p.italic !== undefined) para.font.italic = p.italic;
        if (p.underline !== undefined)
            para.font.underline = p.underline
                ? Word.UnderlineType.single
                : Word.UnderlineType.none;
        if (p.color !== undefined) para.font.color = p.color;

        if (p.alignment !== undefined) {
            const MAP: Record<string, Word.Alignment> = {
                start: Word.Alignment.left,
                center: Word.Alignment.centered,
                end: Word.Alignment.right,
                both: Word.Alignment.justified,
            };
            para.alignment = MAP[p.alignment];
        }

        if (p.spaceBefore !== undefined) para.spaceBefore = p.spaceBefore;
        if (p.spaceAfter !== undefined) para.spaceAfter = p.spaceAfter;
        if (p.firstLineIndent !== undefined) para.firstLineIndent = p.firstLineIndent;
        if (p.leftIndent !== undefined) para.leftIndent = p.leftIndent;
        if (p.rightIndent !== undefined) para.rightIndent = p.rightIndent;

        if (p.lineSpacing !== undefined) {
            para.lineSpacing = p.lineSpacing * 12;
        }
    }
}

/**
 * 在文档开头（§0）插入内容。
 * 策略：取第一个直属段落，在其 before 位置插入；若文档为空则直接用 body.insertParagraph。
 */
async function cmdInsertAtDocumentStart(
    ctx: Word.RequestContext,
    cmd: Extract<ICommand, { action: 'insert_after' }>,
    body: Word.Body,
    insertionTail: Map<string, Word.Range>,
    dummyParas: Word.Paragraph[],
): Promise<void> {
    const wordStyle = STYLE_TAG_TO_WORD[cmd.style] ?? cmd.style;
    const style = mergeStyleWithFallback(null);
    const ooxmls = await markdownToWordOOXML(cmd.text || '', style);

    const tailRange = insertionTail.get(cmd.anchor);

    if (tailRange) {
        // 已有之前插入的内容，链式追加到尾部
        let currentRange = tailRange;
        if (ooxmls?.length > 0) {
            for (const item of ooxmls) {
                currentRange = currentRange.insertOoxml(item.ooxml, Word.InsertLocation.after);
                const sep = currentRange.insertParagraph('', Word.InsertLocation.after);
                dummyParas.push(sep);
                currentRange = sep.getRange(Word.RangeLocation.whole);
            }
        } else {
            const newPara = currentRange.insertParagraph(cmd.text || '', Word.InsertLocation.after);
            newPara.styleBuiltIn = wordStyle as any;
            const sep = newPara.insertParagraph('', Word.InsertLocation.after);
            dummyParas.push(sep);
            currentRange = sep.getRange(Word.RangeLocation.whole);
        }
        insertionTail.set(cmd.anchor, currentRange);
        return;
    }

    // 首次插入：尝试在 body 的第一个段落前插入
    const paragraphs = body.paragraphs;
    paragraphs.load('items');
    await ctx.sync();

    if (paragraphs.items.length > 0) {
        const firstPara = paragraphs.items[0];
        let currentRange: Word.Range;
        if (ooxmls?.length > 0) {
            currentRange = firstPara.getRange(Word.RangeLocation.whole)
                .insertOoxml(ooxmls[0].ooxml, Word.InsertLocation.before);
            for (let i = 1; i < ooxmls.length; i++) {
                const sep = currentRange.insertParagraph('', Word.InsertLocation.after);
                dummyParas.push(sep);
                currentRange = sep.getRange(Word.RangeLocation.whole);
                currentRange = currentRange.insertOoxml(ooxmls[i].ooxml, Word.InsertLocation.after);
            }
        } else {
            const newPara = firstPara.insertParagraph(cmd.text || '', Word.InsertLocation.before);
            newPara.styleBuiltIn = wordStyle as any;
            currentRange = newPara.getRange(Word.RangeLocation.whole);
        }
        const sep = currentRange.insertParagraph('', Word.InsertLocation.after);
        dummyParas.push(sep);
        insertionTail.set(cmd.anchor, sep.getRange(Word.RangeLocation.whole));
    } else {
        // 文档为空：直接追加到 body
        let currentRange: Word.Range;
        if (ooxmls?.length > 0) {
            currentRange = body.getRange(Word.RangeLocation.start)
                .insertOoxml(ooxmls[0].ooxml, Word.InsertLocation.after);
            for (let i = 1; i < ooxmls.length; i++) {
                const sep = currentRange.insertParagraph('', Word.InsertLocation.after);
                dummyParas.push(sep);
                currentRange = sep.getRange(Word.RangeLocation.whole);
                currentRange = currentRange.insertOoxml(ooxmls[i].ooxml, Word.InsertLocation.after);
            }
        } else {
            const newPara = body.insertParagraph(cmd.text || '', Word.InsertLocation.start);
            newPara.styleBuiltIn = wordStyle as any;
            currentRange = newPara.getRange(Word.RangeLocation.whole);
        }
        const sep = currentRange.insertParagraph('', Word.InsertLocation.after);
        dummyParas.push(sep);
        insertionTail.set(cmd.anchor, sep.getRange(Word.RangeLocation.whole));
    }
}

async function cmdInsertAfterWithRef(
    ctx: Word.RequestContext,
    cmd: Extract<ICommand, { action: 'insert_after' }>,
    map: ResolvedMap,
    insertionTail: Map<string, Word.Range>,
    dummyParas: Word.Paragraph[],
): Promise<void> {
    const entry = map.get(cmd.anchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);

    // ── §0：插入文档开头 ────────────────────────────────
    if (entry.type === 'document_start') {
        return cmdInsertAtDocumentStart(ctx, cmd, entry.body, insertionTail, dummyParas);
    }

    const wordStyle = STYLE_TAG_TO_WORD[cmd.style] ?? cmd.style;
    const rawStyle = entry.type === 'paragraph'
        ? await loadParaStyle(ctx, entry.obj)
        : await loadCellStyle(ctx, entry.obj);
    const style = mergeStyleWithFallback(rawStyle);
    const ooxmls = await markdownToWordOOXML(cmd.text || '', style);

    // 若同一锚点已有之前插入的尾部 range，接在它后面；否则重新建立起点
    const tailRange = insertionTail.get(cmd.anchor);

    if (entry.type === 'paragraph') {
        let currentRange: Word.Range;

        if (tailRange) {
            currentRange = tailRange;
        } else {
            // 统一用 insertParagraph(after) 作为插入起点，避免 getRange(after)
            // 在文档末尾段落（包括文档只有唯一段落时）上失败的问题。
            // 该占位段落会在所有命令执行完后统一删除。
            const anchor = entry.obj.insertParagraph('', Word.InsertLocation.after);
            dummyParas.push(anchor);
            currentRange = anchor.getRange(Word.RangeLocation.whole);
        }

        if (ooxmls?.length > 0) {
            for (const item of ooxmls) {
                currentRange = currentRange.insertOoxml(item.ooxml, Word.InsertLocation.after);
                const sep = currentRange.insertParagraph('', Word.InsertLocation.after);
                dummyParas.push(sep);
                currentRange = sep.getRange(Word.RangeLocation.whole);
            }
            insertionTail.set(cmd.anchor, currentRange);
        } else {
            const newPara = currentRange.insertParagraph(cmd.text || '', Word.InsertLocation.after);
            newPara.styleBuiltIn = wordStyle as any;
            const sep = newPara.insertParagraph('', Word.InsertLocation.after);
            dummyParas.push(sep);
            insertionTail.set(cmd.anchor, sep.getRange(Word.RangeLocation.whole));
        }
    } else {
        // entry.type === 'table'
        let currentRange: Word.Range;

        if (tailRange) {
            currentRange = tailRange;
        } else {
            currentRange = entry.obj.getRange(Word.RangeLocation.whole);
        }

        if (ooxmls?.length > 0) {
            for (const item of ooxmls) {
                currentRange = currentRange.insertOoxml(item.ooxml, Word.InsertLocation.after);
                const sep = currentRange.insertParagraph('', Word.InsertLocation.after);
                dummyParas.push(sep);
                currentRange = sep.getRange(Word.RangeLocation.whole);
            }
            insertionTail.set(cmd.anchor, currentRange);
        } else {
            const newPara = currentRange.insertParagraph(cmd.text || '', Word.InsertLocation.after);
            newPara.styleBuiltIn = wordStyle as any;
            const sep = newPara.insertParagraph('', Word.InsertLocation.after);
            dummyParas.push(sep);
            insertionTail.set(cmd.anchor, sep.getRange(Word.RangeLocation.whole));
        }
    }
}

async function cmdDeleteWithRef(
    ctx: Word.RequestContext,
    cmd: Extract<ICommand, { action: 'delete' }>,
    map: ResolvedMap,
): Promise<void> {
    const entry = map.get(cmd.anchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);
    if (entry.type === 'document_start') throw new Error(`Cannot delete §0 (document start)`);
    entry.obj.getRange(Word.RangeLocation.whole).delete();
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

async function cmdAddCommentWithRef(
    ctx: Word.RequestContext,
    cmd: Extract<ICommand, { action: 'add_comment' }>,
    map: ResolvedMap,
): Promise<void> {
    const para = getParaEntry(map, cmd.anchor);

    // 检查批注内容是否包含公式
    const commentContainsFormula = containsFormula(cmd.text);
    if (commentContainsFormula) {
        // 如果批注内容包含公式，则对整个段落添加批注
        const range = para.getRange(Word.RangeLocation.whole);
        range.insertComment(cmd.comment);
    } else {
        // 如果批注内容是纯文本，则搜索并针对特定文本添加批注
        const range = para.getRange();

        // 搜索要标注的文本
        const searchResults = range.search(cmd.text, {
            matchCase: false,
            matchWholeWord: false,
        });

        // 加载搜索结果
        searchResults.load('items');
        await ctx.sync();

        if (searchResults.items.length > 0) {
            // 找到匹配文本，添加批注
            searchResults.items[0].insertComment(cmd.comment);
        } else {
            // 如果未找到精确匹配，对整个段落添加批注
            const wholeRange = para.getRange(Word.RangeLocation.whole);
            wholeRange.insertComment(cmd.comment);
        }
    }
}

async function cmdReplaceCellWithRef(
    ctx: Word.RequestContext,
    cmd: Extract<ICommand, { action: 'replace_cell' }>,
    map: ResolvedMap,
    dummyParas: Word.Paragraph[],
): Promise<void> {
    const m = cmd.anchor.match(/^§(\d+)-R(\d+)$/);
    if (!m) throw new Error(`Invalid cell anchor: ${cmd.anchor}`);
    const rowIndex = parseInt(m[2], 10);

    const table = getTableEntry(map, `§${m[1]}`);
    const cell = table.getCell(rowIndex, cmd.col);
    cell.load('body');
    await ctx.sync();

    const paras = cell.body.paragraphs;
    paras.load('items');
    await ctx.sync();

    const first = paras.items[0];
    const rawStyle = first ? await loadParaStyle(ctx, first) : null;
    const style = mergeStyleWithFallback(rawStyle);
    const ooxmls = await markdownToWordOOXML(cmd.new_text || '', style);

    let range = cell.body.getRange(Word.RangeLocation.content);
    if (ooxmls?.length > 0) {
        let currentRange = range.insertOoxml(ooxmls[0].ooxml, Word.InsertLocation.replace);
        for (let i = 1; i < ooxmls.length; i++) {
            const sep = currentRange.insertParagraph('', Word.InsertLocation.after);
            dummyParas.push(sep);
            currentRange = sep.getRange(Word.RangeLocation.whole);

            currentRange = currentRange.insertOoxml(ooxmls[i].ooxml, Word.InsertLocation.after);
        }
    } else {
        range.insertText(cmd.new_text || '', Word.InsertLocation.replace);
    }
}

async function cmdGetStyleWithRef(
    ctx: Word.RequestContext,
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
        ? await loadParaStyle(ctx, entry.obj)
        : await loadCellStyle(ctx, entry.obj, 0, 0);
    if (rawStyle) {
        cmd.style = rawStyle as WordStyleConfig;
    } else {
        cmd.style = undefined;
    }
}

// ─────────────────────────────────────────────
// ensure_bookmark 实现
// ─────────────────────────────────────────────

async function cmdEnsureBookmarkWithRef(
    ctx: Word.RequestContext,
    cmd: Extract<ICommand, { action: 'ensure_bookmark' }>,
    map: ResolvedMap,
): Promise<void> {
    const entry = map.get(cmd.anchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);
    if (entry.type !== 'paragraph') throw new Error(`${cmd.anchor} is a ${entry.type}, cannot add bookmark`);
    // if (entry.type === 'document_start') throw new Error(`Cannot add bookmark to §0`);

    const para = entry.obj;

    // ── 读取 OOXML，检查是否已有书签 ────────────────────
    const body = ctx.document.body;
    const ooxmlResult = body.getOoxml();
    await ctx.sync();

    const blockIndex = anchorToIndex(cmd.anchor); // §N → N-1
    const existing = findExistingBookmarkInBlock(ooxmlResult.value, blockIndex);

    if (existing) {
        // 已有书签，把书签名写回 cmd 供调用方读取
        cmd.bookmarkName = existing;
        cmd.existed = true;
        return;
    }

    // ── 生成不冲突的书签 ID 和名称 ──────────────────────
    const newId = findMaxBookmarkId(ooxmlResult.value) + 1;
    const bookmarkName = cmd.bookmarkName ?? `_Ref_${cmd.anchor.replace('§', '')}`;

    // ── 正确实现：读取段落 OOXML → 注入书签 → replace ──
    const paraRange = para.getRange(Word.RangeLocation.whole);
    const paraOoxmlResult = paraRange.getOoxml();
    await ctx.sync();

    const injected = injectBookmarkIntoParagraphOoxml(
        paraOoxmlResult.value,
        newId,
        bookmarkName
    );

    paraRange.insertOoxml(injected, Word.InsertLocation.replace);
    await ctx.sync();

    cmd.bookmarkName = bookmarkName;
    cmd.existed = false;
}

async function cmdFocusWithRef(
    ctx: Word.RequestContext,
    cmd: Extract<ICommand, { action: 'focus' }>,
    map: ResolvedMap,
): Promise<void> {
    const entry = map.get(cmd.anchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);

    let range: Word.Range;

    if (entry.type === 'document_start') {
        range = ctx.document.body.getRange(Word.RangeLocation.start);
    } else {
        range = entry.obj.getRange(Word.RangeLocation.whole);
    }
    range.select()
    await ctx.sync();
    await new Promise(resolve => setTimeout(resolve, 1000));
    range.select(Word.SelectionMode.start)
}

async function cmdInsertPageBreakWithRef(
    ctx: Word.RequestContext,
    cmd: Extract<ICommand, { action: 'insert_page_break' }>,
    map: ResolvedMap,
): Promise<void> {
    const entry = map.get(cmd.anchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);
    if (entry.type !== 'paragraph') throw new Error(`${cmd.anchor} is not a paragraph, it's ${entry.type}`);

    const para = entry.obj;
    para.insertBreak(Word.BreakType.page, Word.InsertLocation.after);
}

async function cmdSetPageLayoutWithRef(
    ctx: Word.RequestContext,
    cmd: Extract<ICommand, { action: 'set_page_layout' }>,
): Promise<void> {
    const sections = ctx.document.sections;
    sections.load('items');
    await ctx.sync();

    for (let i = 0; i < sections.items.length; i++) {
        const section = sections.items[i];
        const pageSetup = section.pageSetup;

        if (cmd.orientation) {
            pageSetup.orientation = (cmd.orientation === 'landscape' ? 'Landscape' : 'Portrait') as any;
        }
        if (cmd.margin_top !== undefined) pageSetup.topMargin = cmd.margin_top;
        if (cmd.margin_bottom !== undefined) pageSetup.bottomMargin = cmd.margin_bottom;
        if (cmd.margin_left !== undefined) pageSetup.leftMargin = cmd.margin_left;
        if (cmd.margin_right !== undefined) pageSetup.rightMargin = cmd.margin_right;

        if (cmd.paper_size) {
            const sizeMap: Record<string, string> = {
                'A3': 'A3',
                'A4': 'A4',
                'A5': 'A5',
                'B4': 'B4',
                'B5': 'B5',
                'Letter': 'Letter',
                'Legal': 'Legal',
                'Tabloid': 'Tabloid',
                'Executive': 'Executive',
            };
            const sizeStr = cmd.paper_size.charAt(0).toUpperCase() + cmd.paper_size.slice(1).toLowerCase();
            const normalizedSize = cmd.paper_size.toUpperCase();

            let targetSize = sizeStr;
            if (sizeMap[normalizedSize]) {
                targetSize = sizeMap[normalizedSize];
            } else if (sizeMap[sizeStr]) {
                targetSize = sizeMap[sizeStr];
            }

            pageSetup.paperSize = targetSize as any;
        }
    }
}

// ─────────────────────────────────────────────
// 分发入口
// ─────────────────────────────────────────────

async function executeSingleCommandWithRef(
    ctx: Word.RequestContext,
    cmd: ICommand,
    map: ResolvedMap,
    insertionTail?: Map<string, Word.Range>,
    dummyParas?: Word.Paragraph[],
): Promise<void> {
    switch (cmd.action) {
        case 'replace_text': return cmdReplaceTextWithRef(ctx, cmd, map, dummyParas ?? []);
        case 'apply_style': return cmdApplyStyleWithRef(ctx, cmd as any, map);
        case 'insert_after': return cmdInsertAfterWithRef(ctx, cmd, map, insertionTail ?? new Map(), dummyParas ?? []);
        case 'delete': return cmdDeleteWithRef(ctx, cmd, map);
        case 'replace_cell': return cmdReplaceCellWithRef(ctx, cmd, map, dummyParas ?? []);
        case 'add_comment': return cmdAddCommentWithRef(ctx, cmd, map);
        case 'get_style': return cmdGetStyleWithRef(ctx, cmd as Extract<ICommand, { action: 'get_style' }>, map);
        case 'ensure_bookmark': return cmdEnsureBookmarkWithRef(
            ctx,
            cmd as Extract<ICommand, { action: 'ensure_bookmark' }>,
            map
        );
        case 'focus': return cmdFocusWithRef(ctx, cmd as Extract<ICommand, { action: 'focus' }>, map);
        case 'insert_page_break': return cmdInsertPageBreakWithRef(ctx, cmd as Extract<ICommand, { action: 'insert_page_break' }>, map);
        case 'set_page_layout': return cmdSetPageLayoutWithRef(ctx, cmd as Extract<ICommand, { action: 'set_page_layout' }>);
        default: throw new Error(`Unknown action: ${(cmd as any).action}`);
    }
}