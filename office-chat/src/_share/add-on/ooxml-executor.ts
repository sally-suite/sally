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
import image, { flushPendingImages } from 'chat-list/utils/image';
import { markdownToWordOOXML } from 'chat-list/utils/mark-to-ooxml';
import { WordStyleConfig, HeadingStyle, ParagraphStyle } from 'chat-list/types/word-style';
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
            italic: (para.font?.italic === undefined) ? undefined : para.font.italic,
            underline: (para.font?.underline === undefined) ? undefined : (para.font.underline !== Word.UnderlineType.none),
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
            italic: p.italic ?? f.italic ?? false,
            underline: p.underline ?? f.underline ?? false,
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

export type ReadDocumentOptions = {
    /** 为 true 时将图片落盘并返回 `![imageN](path)` */
    includeImages?: boolean;
};

/**
 * 读取当前 Word 文档，返回锚点格式文本
 * 每次操作前调用，§N 始终反映当前文档状态（与 executeCommands 的顶层 §N 编号一致）
 */
export async function readDocument(options: ReadDocumentOptions = {}): Promise<string> {
    const { includeImages = false } = options;
    return Word.run(async (ctx) => {
        const body = ctx.document.body;
        // getOoxml() 返回完整的 Flat OPC XML
        const ooxml = body.getOoxml();
        await ctx.sync();

        const converter = new OOXMLConverter();
        const anchored = await converter.convertFromXml(ooxml.value, {
            imageMode: 'skip',
            includeTableParagraphs: false,
            ...(includeImages
                ? {
                      onProcessImage: async (img: { base64: string; imageName: string }) => {
                          const path = await image.set(img.base64);
                          return `![${img.imageName}](${path})`;
                      },
                  }
                : {}),
        });
        return anchored;
    });
}

/**
 * 根据锚点获取段落或表格对象
 * 使用场景：调试、手动编辑、测试
 * 
 * 支持的锚点格式：
 * - §N: 获取第N个段落（e.g., '§5'）
 * - TN: 获取第N个表格（e.g., 'T2'）
 */
export async function getObjectByAnchor(anchor: string): Promise<Word.Paragraph | Word.Table> {
    if (!anchor) throw new Error('Invalid anchor: empty');

    return Word.run(async (ctx) => {
        const body = ctx.document.body;
        const paragraphs = body.paragraphs;
        const tables = body.tables;
        const ooxml = body.getOoxml();
        paragraphs.load('items');
        tables.load('items');
        await ctx.sync();

        if (anchor.startsWith('§')) {
            const parsed = parseParagraphAnchor(anchor);
            if (parsed.kind === 'stable' || parsed.kind === 'both') {
                for (const para of paragraphs.items) {
                    para.load('tableNestingLevel');
                }
                await ctx.sync();
                const topLevel: Word.Paragraph[] = [];
                for (const para of paragraphs.items) {
                    if ((para as any).tableNestingLevel === 0) topLevel.push(para);
                }
                const ids = extractTopLevelParagraphIdsFromBodyOoxml(ooxml.value);
                const key = normalizeStableIdToken(parsed.stableId);
                for (let i = 0; i < ids.length; i++) {
                    if (ids[i] && normalizeStableIdToken(ids[i]!) === key && topLevel[i]) {
                        return topLevel[i];
                    }
                }
                throw new Error(`Paragraph id not found: ${anchor}`);
            }
            const n = parsed.kind === 'index' ? parsed.index : parseInt(anchor.substring(1), 10);
            if (isNaN(n) || n < 1) throw new Error(`Invalid paragraph anchor: ${anchor}`);

            paragraphs.load('items');
            await ctx.sync();

            for (const para of paragraphs.items) {
                para.load('tableNestingLevel');
            }
            await ctx.sync();
            const topLevel: Word.Paragraph[] = [];
            for (const para of paragraphs.items) {
                if ((para as any).tableNestingLevel === 0) topLevel.push(para);
            }
            const para = topLevel[n - 1] ?? paragraphs.items[n - 1];
            if (!para) throw new Error(`Paragraph ${anchor} not found in document`);

            return para;
        }
        
        // 处理 T# 格式（表格）
        if (anchor.startsWith('T')) {
            const n = parseInt(anchor.substring(1), 10);
            if (isNaN(n) || n < 1) throw new Error(`Invalid table anchor: ${anchor}`);
            
            tables.load('items');
            await ctx.sync();
            
            const table = tables.items[n - 1]; // TN is 1-based, items array is 0-based
            if (!table) throw new Error(`Table ${anchor} not found in document`);
            
            return table;
        }
        
        throw new Error(`Unknown anchor format: ${anchor}`);
    });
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


export async function executeCommands(commands: ICommand[]): Promise<ICommandResult> {
    // 展开多 anchor 命令（如 "§1,§3" → 两条独立命令）
    commands = expandCommands(commands);

    const applied: ICommand[] = [];
    const failed: Array<{ command: ICommand; reason: string }> = [];
    if (typeof OfficeExtension !== 'undefined' && OfficeExtension.config) {
        OfficeExtension.config.extendedErrorLogging = true;
    }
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

            // 批量加载所有段落的样式属性（在预缓存阶段完成所有 sync，避免后续多次 sync 导致 proxy 引用失效）
            for (const para of paragraphs.items) {
                para.load([
                    'styleBuiltIn', 'style',
                    'font/size', 'font/name', 'font/bold', 'font/color','font/italic', 'font/underline',
                    'alignment', 'spaceBefore', 'spaceAfter',
                    'lineSpacing', 'lineSpacingRule', 'firstLineIndent',
                    'tableNestingLevel',
                ]);
            }
            await ctx.sync();

            const topLevelParagraphs: Word.Paragraph[] = [];
            for (const para of paragraphs.items) {
                if ((para as any).tableNestingLevel === 0) {
                    topLevelParagraphs.push(para);
                }
            }
            const ooxmlParaIds = extractTopLevelParagraphIdsFromBodyOoxml(ooxml.value);
            const stableIdToPara = new Map<string, Word.Paragraph>();
            ooxmlParaIds.forEach((id, i) => {
                if (id && topLevelParagraphs[i]) {
                    stableIdToPara.set(normalizeStableIdToken(id), topLevelParagraphs[i]);
                }
            });

            // 构建 paragraphStyleCache (index → rawStyle + isHeading)，并确定 normalStyle
            const paragraphStyleCache: ParagraphStyleCache = new Map();
            // 收集所有非标题段落的样式，取出现频率最高的作为 normalStyle
            const normalCandidates: Partial<WordStyleConfig>[] = [];

            for (let i = 0; i < paragraphs.items.length; i++) {
                const para = paragraphs.items[i];
                const builtIn = (para as any).styleBuiltIn ?? '';
                const styleName = (para as any).style ?? '';
                const isHeading = isHeadingStyle(builtIn) || isHeadingStyle(styleName);
                const rawStyle = buildRawStyleFromParagraph(para);

                paragraphStyleCache.set(i, { rawStyle, isHeading });

                if (!isHeading) {
                    // 过滤掉空段落（没有字体信息的）
                    if (rawStyle.paragraph?.fontSize) {
                        normalCandidates.push(rawStyle);
                    }
                }
            }

            // 取众数：按 fontSize + fontFamily 组合分组，找出现最多的
            const mostFrequentRaw = pickMostFrequentStyle(normalCandidates);
            const normalStyle: WordStyleConfig = mostFrequentRaw
                ? mergeStyleWithFallback(mostFrequentRaw)
                : getStyleConfig(i18n.resolvedLanguage || 'en-US');

            // ── 构建 ResolvedMap ──────────────────────────────
            const map: ResolvedMap = new Map();

            for (const cmd of commands) {
                // replace_cell / apply_style 等的单元格锚点是 T1-R0 或 T1-R0-C2 格式，提取基础锚点 T1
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
                    map.set(baseAnchor, { type: 'document_start', body });
                    continue;
                }

                if (resolved.type === 'paragraph') {
                    let obj: Word.Paragraph | undefined;
                    if (resolved.stableId) {
                        obj = stableIdToPara.get(normalizeStableIdToken(resolved.stableId));
                    } else {
                        obj = topLevelParagraphs[resolved.index] ?? paragraphs.items[resolved.index];
                    }
                    if (!obj) {
                        failed.push({
                            command: cmd,
                            reason: resolved.stableId
                                ? `${baseAnchor} paragraph id not found`
                                : `${baseAnchor} paragraph not found (out of range)`,
                        });
                        continue;
                    }
                    map.set(baseAnchor, { type: 'paragraph', obj });
                } else if (resolved.type === 'table') {
                    const obj = tables.items[resolved.index];
                    if (!obj) {
                        failed.push({ command: cmd, reason: `${baseAnchor} table not found (out of range)` });
                        continue;
                    }
                    map.set(baseAnchor, { type: 'table', obj });
                }
            }

            // ── 逐条执行 ──────────────────────────────────────
            // insertionTail: 记录每个锚点最后一次 insert_element 插入的末尾 Range
            // 用于保证多条 insert_element 到同一锚点时，顺序正确（链式追加）
            const insertionTail: Map<string, Word.Range> = new Map();
            const dummyParas: Word.Paragraph[] = []; // 存储临时隔离段落

            for (const cmd of commands) {
                // 已在构建 map 阶段失败的跳过
                const baseAnchor = cmd.anchor.replace(/-R\d+(?:-C\d+)?$/, '');
                if (!map.has(baseAnchor)) continue;

                try {
                    await executeSingleCommandWithRef(ctx, cmd, map, paragraphStyleCache, normalStyle, insertionTail, dummyParas);
                    await ctx.sync();
                    applied.push(cmd);
                } catch (e: any) {
                    console.log("Error: " + e);
                    if (e instanceof OfficeExtension.Error) {
                        console.log("Debug info: " + JSON.stringify(e.debugInfo));
                    }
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
        console.log("Error: " + e);
        if (e instanceof OfficeExtension.Error) {
            console.log("Debug info: " + JSON.stringify(e.debugInfo));
        }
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

type StyleCacheEntry = {
    rawStyle: Partial<WordStyleConfig>;
    isHeading: boolean;
};
type ParagraphStyleCache = Map<number, StyleCacheEntry>;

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

/**
 * 从文档中读取第一个 Normal（正文）段落的实际样式
 * 找不到时才降级到 getStyleConfig fallback
 */
async function loadNormalParaStyle(ctx: Word.RequestContext): Promise<WordStyleConfig> {
    const body = ctx.document.body;
    const paragraphs = body.paragraphs;
    paragraphs.load('items');
    await ctx.sync();

    // 加载所有段落的 style/styleBuiltIn，找第一个 Normal
    for (const para of paragraphs.items) {
        para.load(['styleBuiltIn', 'style']);
    }
    await ctx.sync();

    const normalPara = paragraphs.items.find(p => {
        const s = (p as any).styleBuiltIn ?? '';
        const sName = (p as any).style ?? '';
        return /^normal$/i.test(s) || /^normal$/i.test(sName) || s === 'normal';
    });

    if (normalPara) {
        const raw = await loadParaStyle(ctx, normalPara);
        return mergeStyleWithFallback(raw);
    }

    // 文档中没有 Normal 段落，降级用 getStyleConfig
    return getStyleConfig(i18n.resolvedLanguage || 'en-US');
}

// ─────────────────────────────────────────────
// 样式工具
// ─────────────────────────────────────────────

async function loadParaStyle(ctx: Word.RequestContext, para: Word.Paragraph): Promise<Partial<WordStyleConfig> & { _builtInStyle?: string }> {
    para.load(['font/size', 'font/name', 'font/bold', 'font/color', 'font/italic', 'font/underline',
        'alignment', 'spaceBefore',
        'spaceAfter', 'lineSpacing', 'lineSpacingRule',
        'firstLineIndent', 'styleBuiltIn', 'style']);  // 新增 styleBuiltIn, style

    await ctx.sync();

    const raw = buildRawStyleFromParagraph(para);
    // 把样式名透传出去，供调用方判断
    return { ...raw, _builtInStyle: (para as any).styleBuiltIn ?? (para as any).style ?? '' };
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
 * 扫描 OOXML，返回第 paragraphIndex（0-based）个 w:p 段落上已有的书签名
 * 找不到返回 null
 */
function findExistingBookmarkInParagraph(ooxml: string, paragraphIndex: number): string | null {
    const doc = new DOMParser().parseFromString(ooxml, 'application/xml');
    const pNodes = doc.getElementsByTagNameNS(
        'http://schemas.openxmlformats.org/wordprocessingml/2006/main', 'p'
    );
    if (paragraphIndex < 0 || paragraphIndex >= pNodes.length) return null;

    const p = pNodes[paragraphIndex];
    const marks = p.getElementsByTagNameNS(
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
    paragraphStyleCache: ParagraphStyleCache,
    normalStyle: WordStyleConfig,
    dummyParas: Word.Paragraph[],
): Promise<void> {
    // ── 确保非修订模式：读取当前模式，临时关闭，执行后恢复 ──
    const document = ctx.document;
    document.load('changeTrackingMode');
    await ctx.sync();
    const originalTrackingMode = document.changeTrackingMode;

    // 仅当当前不是 off 时才切换，避免多余 sync
    if (originalTrackingMode !== Word.ChangeTrackingMode.off) {
        document.changeTrackingMode = Word.ChangeTrackingMode.off;
        await ctx.sync();
    }

    try {
        const para = getParaEntry(map, cmd.anchor);
        const resolved = resolveAnchor(cmd.anchor);
        const idx = resolved.type === 'paragraph' ? resolved.index : 0;
        const cached = paragraphStyleCache.get(idx);
        const style = cached
            ? mergeStyleWithFallback(cached.rawStyle)
            : normalStyle;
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
    } finally {
        // 恢复原有修订模式配置
        if (originalTrackingMode !== Word.ChangeTrackingMode.off) {
            document.changeTrackingMode = originalTrackingMode;
            await ctx.sync();
        }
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

/**
 * 把精细样式属性 patch 到单个段落（apply_style 的 props 部分，
 * 正文段落与单元格段落共用）
 */
function applyStylePropsToParagraph(para: Word.Paragraph, p: NonNullable<Extract<ICommand, { action: 'apply_style' }>['props']>): void {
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

/**
 * 取单元格（逻辑列）内全部段落：内部完成 逻辑列→物理列 映射与 load/sync。
 * 逻辑列为 [MERGE:V] 延续格时抛错，避免静默写错列。
 */
async function getCellParagraphsLogical(
    ctx: Word.RequestContext,
    table: Word.Table,
    tableIdx: number,
    row: number,
    logicalCol: number,
    anchorLabel: string,
): Promise<Word.Paragraph[]> {
    const ooxmlResult = ctx.document.body.getOoxml();
    await ctx.sync();

    const physicalCol = resolveLogicalToPhysicalCol(
        ooxmlResult.value, tableIdx, row, logicalCol
    );
    if (physicalCol === -1) {
        throw new Error(`Logical col ${logicalCol} in ${anchorLabel} is a merged cell ([MERGE:V]), cannot access`);
    }

    const cell = table.getCell(row, physicalCol);
    cell.load('body');
    await ctx.sync();

    const paras = cell.body.paragraphs;
    paras.load('items');
    await ctx.sync();

    if (paras.items.length === 0) {
        throw new Error(`No paragraph found in ${anchorLabel}`);
    }
    return paras.items;
}

async function cmdApplyStyleWithRef(
    ctx: Word.RequestContext,
    cmd: Extract<ICommand, { action: 'apply_style' }>,
    map: ResolvedMap,
): Promise<void> {
    // ── 单元格锚点（T1-R0-C2）：对该单元格内所有段落应用样式 ──
    const cellInfo = parseCellAnchor(cmd.anchor);
    let paras: Word.Paragraph[];
    if (cellInfo) {
        const table = getTableEntry(map, cellInfo.table);
        paras = await getCellParagraphsLogical(
            ctx, table, cellInfo.tableIdx, cellInfo.row, cellInfo.col, cmd.anchor
        );
    } else {
        paras = [getParaEntry(map, cmd.anchor)];
    }

    for (const para of paras) {
        // 第一步：应用内置样式基线（重置大部分格式）
        if (cmd.role) {
            if (ROLE_TO_BUILTIN[cmd.role]) {
                // 使用枚举内置样式
                para.styleBuiltIn = ROLE_TO_BUILTIN[cmd.role] as Word.BuiltInStyleName;
            }
        }

        // 第二步：精细属性覆盖（patch，仅改传入字段）
        if (cmd.props) {
            applyStylePropsToParagraph(para, cmd.props);
        }
    }
}

/**
 * 在文档开头（§0）插入内容。
 * 策略：取第一个直属段落，在其 before 位置插入；若文档为空则直接用 body.insertParagraph。
 */
async function cmdInsertAtDocumentStart(
    ctx: Word.RequestContext,
    cmd: Extract<ICommand, { action: 'insert_element' }>,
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

const HEADING_BUILTIN_STYLES = new Set([
    'Heading1', 'Heading2', 'Heading3', 'Heading4', 'Heading5', 'Heading6',
    'heading1', 'heading2', 'heading3', 'heading4', 'heading5', 'heading6',
    'Title', 'Subtitle',
    // styleBuiltIn 枚举值（Office JS 用驼峰）
    'heading1', 'heading2', 'heading3', 'heading4', 'heading5', 'heading6',
]);

function isHeadingStyle(builtIn: string | undefined): boolean {
    if (!builtIn) return false;
    // Office JS styleBuiltIn 返回如 "heading1"，style 返回如 "Heading 1"
    return /^heading\d$/i.test(builtIn)
        || /^Heading\s*\d$/i.test(builtIn)
        || /^(title|subtitle)$/i.test(builtIn);
}

async function cmdInsertAfterWithRef(
    ctx: Word.RequestContext,
    cmd: Extract<ICommand, { action: 'insert_element' }>,
    map: ResolvedMap,
    paragraphStyleCache: ParagraphStyleCache,
    normalStyle: WordStyleConfig,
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
    // 根据 cmd.style 判断 LLM 要插入的是标题还是正文
    // 正文插入到标题下方时，不能继承标题样式
    const isInsertHeading = isHeadingStyle(wordStyle);

    // 从预构建缓存取样式，零额外 sync
    let style: WordStyleConfig;
    if (entry.type === 'paragraph') {
        const resolved = resolveAnchor(cmd.anchor);
        const idx = resolved.type === 'paragraph' ? resolved.index : 0;
        const cached = paragraphStyleCache.get(idx);
        if (isInsertHeading) {
            // 插入标题：直接用锚点样式
            style = cached
                ? mergeStyleWithFallback(cached.rawStyle)
                : normalStyle;
        } else {
            // 插入正文：锚点是标题时用 normalStyle 代替，避免正文继承标题样式
            style = (cached && !cached.isHeading)
                ? mergeStyleWithFallback(cached.rawStyle)
                : normalStyle;
        }
    } else {
        // table cell 仍需实时读取（表格不在 cache 里）
        const rawStyle = await loadCellStyle(ctx, entry.obj);
        style = mergeStyleWithFallback(rawStyle);
    }

    const ooxmls = await markdownToWordOOXML(cmd.text || '', style);

    const tailRange = insertionTail.get(cmd.anchor);
    const isBefore = cmd.position === 'before';

    if (entry.type === 'paragraph') {
        let currentRange: Word.Range;

        if (tailRange) {
            currentRange = tailRange;
        } else {
            // ── 修复核心 ──────────────────────────────────────────
            // 直接在段落前/后插入空段落作为 buffer，拿到它的 Range
            // 然后把内容插入 buffer 的 content 位置（replace），
            // 而不是 buffer 的 after（after 仍然可能被表格吸附）
            const insertLoc = isBefore ? Word.InsertLocation.before : Word.InsertLocation.after;
            const bufferPara = entry.obj.insertParagraph('', insertLoc);
            await ctx.sync();

            if (ooxmls?.length > 0) {
                // 把第一块内容直接 replace 进 bufferPara 的 content
                let contentRange = bufferPara.getRange(Word.RangeLocation.content);
                currentRange = contentRange.insertOoxml(ooxmls[0].ooxml, Word.InsertLocation.replace);

                for (let i = 1; i < ooxmls.length; i++) {
                    const sep = currentRange.insertParagraph('', Word.InsertLocation.after);
                    dummyParas.push(sep);
                    currentRange = sep.getRange(Word.RangeLocation.whole);
                    currentRange = currentRange.insertOoxml(ooxmls[i].ooxml, Word.InsertLocation.after);
                }
            } else {
                bufferPara.insertText(cmd.text || '', Word.InsertLocation.replace);
                bufferPara.styleBuiltIn = wordStyle as any;
                currentRange = bufferPara.getRange(Word.RangeLocation.whole);
            }

            const sep = currentRange.insertParagraph('', Word.InsertLocation.after);
            dummyParas.push(sep);
            insertionTail.set(cmd.anchor, sep.getRange(Word.RangeLocation.whole));
            return;
        }

        // tailRange 存在时的链式追加路径（不变）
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

        // First insert direction: use before/after based on position; chain inserts always use after
        const firstDir = !tailRange && isBefore ? Word.InsertLocation.before : Word.InsertLocation.after;

        if (ooxmls?.length > 0) {
            currentRange = currentRange.insertOoxml(ooxmls[0].ooxml, firstDir);
            const sep = currentRange.insertParagraph('', Word.InsertLocation.after);
            dummyParas.push(sep);
            currentRange = sep.getRange(Word.RangeLocation.whole);
            for (let i = 1; i < ooxmls.length; i++) {
                currentRange = currentRange.insertOoxml(ooxmls[i].ooxml, Word.InsertLocation.after);
                const sep = currentRange.insertParagraph('', Word.InsertLocation.after);
                dummyParas.push(sep);
                currentRange = sep.getRange(Word.RangeLocation.whole);
            }
            insertionTail.set(cmd.anchor, currentRange);
        } else {
            const newPara = currentRange.insertParagraph(cmd.text || '', firstDir);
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
    // 在给定 Range 上搜索 cmd.text，命中即对首个匹配插入批注并返回 true；未命中返回 false
    const tryCommentOnRange = async (range: Word.Range): Promise<boolean> => {
        // 检查批注内容是否包含公式：包含公式时无法精确搜索，直接对整段加批注
        if (containsFormula(cmd.text)) {
            range.insertComment(cmd.comment);
            return true;
        }
        const searchResults = range.search(cmd.text, {
            matchCase: false,
            matchWholeWord: false,
        });
        searchResults.load('items');
        await ctx.sync();
        if (searchResults.items.length > 0) {
            searchResults.items[0].insertComment(cmd.comment);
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
        let paras: Word.Paragraph[];

        if (cellInfo) {
            // 单元格锚点：复用 getCellParagraphsLogical（内部处理逻辑列→物理列映射与合并单元格）
            paras = await getCellParagraphsLogical(
                ctx, table, cellInfo.tableIdx, cellInfo.row, cellInfo.col, cmd.anchor
            );
        } else {
            // 行锚点（旧格式 T1-R0）：遍历该行所有单元格的全部段落（文本可能在任意列）
            table.load('columnCount');
            await ctx.sync();
            const colCount = ((table as any).columnCount as number) || 0;
            paras = [];
            for (let c = 0; c < colCount; c++) {
                try {
                    const cell = table.getCell(rowIndex, c);
                    cell.load('body');
                    await ctx.sync();
                    const ps = cell.body.paragraphs;
                    ps.load('items');
                    await ctx.sync();
                    paras = paras.concat(ps.items);
                } catch (e) {
                    // 合并延续格或越界列：跳过
                }
            }
            if (paras.length === 0) throw new Error(`No paragraph found in ${cmd.anchor}`);
        }

        // 逐段搜索，首个命中即加批注
        for (const para of paras) {
            if (await tryCommentOnRange(para.getRange(Word.RangeLocation.whole))) {
                return;
            }
        }
        // 未找到精确匹配：回退对单元格/行内首个段落整段加批注（与段落锚点行为一致）
        await tryCommentOnRange(paras[0].getRange(Word.RangeLocation.whole));
        return;
    }

    // ── 段落锚点（§N）：原逻辑 ──────────────────────────
    const para = getParaEntry(map, cmd.anchor);
    if (!(await tryCommentOnRange(para.getRange(Word.RangeLocation.whole)))) {
        // 未找到精确匹配，对整个段落添加批注
        para.getRange(Word.RangeLocation.whole).insertComment(cmd.comment);
    }
}

/**
 * 从 OOXML 中解析指定表格、指定行的逻辑列 → 物理列映射
 * 返回 physicalCol（传给 table.getCell 的第二个参数）
 * 返回 -1 表示该逻辑列是 [MERGE:V]（纵向合并延续格，不可写）
 *
 * 修复：所有 getElementsByTagNameNS 改为只查直接子节点，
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

    // physIdx 在 Office JS 中的含义：
    // vMerge 延续格不占 physIdx（getCell 跳过它们）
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

async function cmdReplaceCellWithRef(
    ctx: Word.RequestContext,
    cmd: Extract<ICommand, { action: 'replace_cell' }>,
    map: ResolvedMap,
    dummyParas: Word.Paragraph[],
): Promise<void> {
    // 新写法：T1-R0-C2（行列都在锚点内）；旧写法：T1-R0 + cmd.col
    const cellInfo = parseCellAnchor(cmd.anchor);
    const legacy = cmd.anchor.match(/^T(\d+)-R(\d+)$/);
    if (!cellInfo && !legacy) throw new Error(`Invalid cell anchor: ${cmd.anchor}`);
    const tableIdx = cellInfo ? cellInfo.tableIdx : parseInt(legacy![1], 10) - 1;
    const rowIndex = cellInfo ? cellInfo.row : parseInt(legacy![2], 10);
    const logicalCol = cellInfo ? cellInfo.col : cmd.col;

    const table = getTableEntry(map, cellInfo ? cellInfo.table : `T${legacy![1]}`);

    // ── 读取 OOXML，计算逻辑列 → 物理列映射 ─────────────────
    const body = ctx.document.body;
    const ooxmlResult = body.getOoxml();
    await ctx.sync();

    const physicalCol = resolveLogicalToPhysicalCol(
        ooxmlResult.value, tableIdx, rowIndex, logicalCol
    );

    if (physicalCol === -1) {
        throw new Error(`Logical col ${logicalCol} in T${tableIdx + 1}-R${rowIndex} is a merged cell ([MERGE:V]), cannot write`);
    }

    // ── 用物理列索引拿到单元格 ───────────────────────────────
    const cell = table.getCell(rowIndex, physicalCol);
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
    paragraphStyleCache: ParagraphStyleCache,
): Promise<void> {
    // ── 单元格锚点（T1-R0-C2）：读取单元格内首个段落的有效样式 ──
    const cellInfo = parseCellAnchor(cmd.anchor);
    if (cellInfo) {
        const table = getTableEntry(map, cellInfo.table);
        const paras = await getCellParagraphsLogical(
            ctx, table, cellInfo.tableIdx, cellInfo.row, cellInfo.col, cmd.anchor
        );
        const rawStyle = await loadParaStyle(ctx, paras[0]);
        cmd.style = (rawStyle as WordStyleConfig) ?? undefined;
        return;
    }

    const entry = map.get(cmd.anchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);
    if (entry.type === 'document_start') {
        cmd.style = undefined;
        return;
    }
    if (entry.type === 'paragraph') {
        const resolved = resolveAnchor(cmd.anchor);
        const idx = resolved.type === 'paragraph' ? resolved.index : 0;
        const cached = paragraphStyleCache.get(idx);
        cmd.style = cached ? (cached.rawStyle as WordStyleConfig) : undefined;
    } else {
        const rawStyle = await loadCellStyle(ctx, entry.obj, 0, 0);
        cmd.style = rawStyle ? (rawStyle as WordStyleConfig) : undefined;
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

    const resolved = resolveAnchor(cmd.anchor);
    if (resolved.type !== 'paragraph') throw new Error(`Cannot add bookmark to non-paragraph`);
    const existing = findExistingBookmarkInParagraph(ooxmlResult.value, resolved.index);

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
    // Strip row/col suffix to get base anchor for map lookup (map keys are "T1" not "T1-R0-C2")
    const baseAnchor = cmd.anchor.replace(/-R\d+(?:-C\d+)?$/, '');
    const entry = map.get(baseAnchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);

    let range: Word.Range;

    if (entry.type === 'document_start') {
        range = ctx.document.body.getRange(Word.RangeLocation.start);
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
                const body = ctx.document.body;
                const ooxmlResult = body.getOoxml();
                await ctx.sync();

                const tableIdx = cellInfo ? cellInfo.tableIdx : parseInt(cmd.anchor.match(/^T(\d+)/)![1], 10) - 1;
                const physicalCol = resolveLogicalToPhysicalCol(
                    ooxmlResult.value, tableIdx, rowIndex, logicalCol
                );
                if (physicalCol === -1) {
                    throw new Error(
                        `Column ${logicalCol} in ${cmd.anchor} is a merged cell ([MERGE:V]), cannot focus`
                    );
                }
                const cell = entry.obj.getCell(rowIndex, physicalCol);
                cell.load('body');
                await ctx.sync();
                range = cell.body.getRange(Word.RangeLocation.start);
            } else {
                // ── 聚焦整行：定位到该行第一个可访问单元格 ──
                const cell = entry.obj.getCell(rowIndex, 0);
                cell.load('body');
                await ctx.sync();
                range = cell.body.getRange(Word.RangeLocation.start);
            }
        } else {
            // ── 聚焦整表（无 -R 后缀）──
            range = entry.obj.getRange(Word.RangeLocation.whole);
        }
    } else {
        range = entry.obj.getRange(Word.RangeLocation.whole);
    }
    range.select();
    await ctx.sync();
    await new Promise(resolve => setTimeout(resolve, 1000));
    range.select(Word.SelectionMode.start);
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
    const location = cmd.position === 'before' ? Word.InsertLocation.before : Word.InsertLocation.after;
    para.insertBreak(Word.BreakType.page, location);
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
    <w:t>（After opening the document, please right-click the table of contents → Update Field.）</w:t>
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

/**
 * Insert chart Flat OPC via an empty buffer paragraph.
 * Chart insertOoxml returns a Range that cannot chain insertParagraph — use buffer + sync.
 */
async function insertChartOoxmlWithBuffer(
    ctx: Word.RequestContext,
    chartOoxml: string,
    baseRange: Word.Range,
    position: 'before' | 'after',
    dummyParas: Word.Paragraph[],
): Promise<Word.Range> {
    const insertLoc = position === 'before' ? Word.InsertLocation.before : Word.InsertLocation.after;
    const bufferPara = baseRange.insertParagraph('', insertLoc);
    await ctx.sync();
    const wholeRange = bufferPara.getRange(Word.RangeLocation.whole);
    wholeRange.insertOoxml(chartOoxml, Word.InsertLocation.replace);
    await ctx.sync();
    const sep = bufferPara.insertParagraph('', Word.InsertLocation.after);
    dummyParas.push(sep);
    return sep.getRange(Word.RangeLocation.whole);
}

async function cmdInsertChartWithRef(
    ctx: Word.RequestContext,
    cmd: Extract<ICommand, { action: 'insert_chart' }>,
    map: ResolvedMap,
    insertionTail: Map<string, Word.Range>,
    dummyParas: Word.Paragraph[],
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

    const position = cmd.position === 'before' ? 'before' : 'after';

    if (entry.type === 'document_start') {
        const paragraphs = entry.body.paragraphs;
        paragraphs.load('items');
        await ctx.sync();

        if (paragraphs.items.length === 0) {
            const bufferPara = entry.body.insertParagraph('', Word.InsertLocation.start);
            await ctx.sync();
            bufferPara.getRange(Word.RangeLocation.whole).insertOoxml(chartOoxml, Word.InsertLocation.replace);
            await ctx.sync();
            return;
        }

        const base = paragraphs.items[0].getRange(Word.RangeLocation.whole);
        const tail = await insertChartOoxmlWithBuffer(ctx, chartOoxml, base, position, dummyParas);
        insertionTail.set(cmd.anchor, tail);
        return;
    }

    const tailRange = insertionTail.get(cmd.anchor);
    let baseRange: Word.Range;

    if (entry.type === 'paragraph') {
        baseRange = tailRange ?? entry.obj.getRange(Word.RangeLocation.whole);
    } else {
        baseRange = tailRange ?? entry.obj.getRange(Word.RangeLocation.whole);
    }

    // Chained inserts at the same anchor always append after the previous tail.
    const insertPosition = tailRange ? 'after' : position;
    const tail = await insertChartOoxmlWithBuffer(
        ctx,
        chartOoxml,
        baseRange,
        insertPosition,
        dummyParas,
    );
    insertionTail.set(cmd.anchor, tail);
}

async function cmdInsertTocWithRef(
    ctx: Word.RequestContext,
    cmd: Extract<ICommand, { action: 'insert_toc' }>,
    map: ResolvedMap,
    insertionTail: Map<string, Word.Range>,
    dummyParas: Word.Paragraph[],
): Promise<void> {
    const entry = map.get(cmd.anchor);
    if (!entry) throw new Error(`${cmd.anchor} not found`);

    const tocOoxml = buildTocOoxml(
        cmd.min_level ?? 1,
        cmd.max_level ?? 3,
        cmd.title,
    );

    let insertTarget: Word.Range;

    if (entry.type === 'document_start') {
        const paragraphs = entry.body.paragraphs;
        paragraphs.load('items');
        await ctx.sync();

        insertTarget = paragraphs.items.length > 0
            ? paragraphs.items[0].getRange(Word.RangeLocation.whole)
            : entry.body.getRange(Word.RangeLocation.start);

        insertTarget.insertOoxml(tocOoxml, Word.InsertLocation.before);
    } else if (entry.type === 'paragraph') {
        const tailRange = insertionTail.get(cmd.anchor);
        const base = tailRange ?? entry.obj.getRange(Word.RangeLocation.whole);
        const inserted = base.insertOoxml(tocOoxml, Word.InsertLocation.after);
        const sep = inserted.insertParagraph('', Word.InsertLocation.after);
        dummyParas.push(sep);
        insertionTail.set(cmd.anchor, sep.getRange(Word.RangeLocation.whole));
    } else {
        // table anchor
        const tailRange = insertionTail.get(cmd.anchor);
        const base = tailRange ?? entry.obj.getRange(Word.RangeLocation.whole);
        const inserted = base.insertOoxml(tocOoxml, Word.InsertLocation.after);
        const sep = inserted.insertParagraph('', Word.InsertLocation.after);
        dummyParas.push(sep);
        insertionTail.set(cmd.anchor, sep.getRange(Word.RangeLocation.whole));
    }
}

// ─────────────────────────────────────────────
// 分发入口
// ─────────────────────────────────────────────

async function executeSingleCommandWithRef(
    ctx: Word.RequestContext,
    cmd: ICommand,
    map: ResolvedMap,
    paragraphStyleCache: ParagraphStyleCache,
    normalStyle: WordStyleConfig,
    insertionTail?: Map<string, Word.Range>,
    dummyParas?: Word.Paragraph[],
): Promise<void> {
    switch (cmd.action) {
        case 'replace_text': return cmdReplaceTextWithRef(ctx, cmd, map, paragraphStyleCache, normalStyle, dummyParas ?? []);
        case 'apply_style': return cmdApplyStyleWithRef(ctx, cmd as any, map);
        case 'insert_element': return cmdInsertAfterWithRef(ctx, cmd, map, paragraphStyleCache, normalStyle, insertionTail ?? new Map(), dummyParas ?? []);
        case 'delete': return cmdDeleteWithRef(ctx, cmd, map);
        case 'replace_cell': return cmdReplaceCellWithRef(ctx, cmd, map, dummyParas ?? []);
        case 'add_comment': return cmdAddCommentWithRef(ctx, cmd, map);
        case 'get_style': return cmdGetStyleWithRef(ctx, cmd as Extract<ICommand, { action: 'get_style' }>, map, paragraphStyleCache);
        case 'ensure_bookmark': return cmdEnsureBookmarkWithRef(
            ctx,
            cmd as Extract<ICommand, { action: 'ensure_bookmark' }>,
            map
        );
        case 'focus': return cmdFocusWithRef(ctx, cmd as Extract<ICommand, { action: 'focus' }>, map);
        case 'insert_page_break': return cmdInsertPageBreakWithRef(ctx, cmd as Extract<ICommand, { action: 'insert_page_break' }>, map);
        case 'set_page_layout': return cmdSetPageLayoutWithRef(ctx, cmd as Extract<ICommand, { action: 'set_page_layout' }>);
        case 'insert_toc': return cmdInsertTocWithRef(
            ctx,
            cmd as Extract<ICommand, { action: 'insert_toc' }>,
            map,
            insertionTail ?? new Map(),
            dummyParas ?? [],
        );
        case 'insert_chart': return cmdInsertChartWithRef(
            ctx,
            cmd as Extract<ICommand, { action: 'insert_chart' }>,
            map,
            insertionTail ?? new Map(),
            dummyParas ?? [],
        );
        default: throw new Error(`Unknown action: ${(cmd as any).action}`);
    }
}
// ─────────────────────────────────────────────
// 图片提取：按锚点/选区/全文把 Word 图片存入虚拟文件系统
// ─────────────────────────────────────────────

import { parseFlatOpcMediaImages as parseMediaImagesInOrder } from 'chat-list/utils/ooxml-media';

export type ExtractImageScope = 'selection' | 'anchor' | 'all';

export interface ExtractedImage {
    /** 图片在本次提取中的名称（image1、image2…，与文档占位符编号对应） */
    name: string;
    /** 虚拟文件系统中的路径，可直接用于 markdown 或视觉读取 */
    path: string;
}

/**
 * 提取 Word 图片并存入虚拟文件系统。
 *
 * - scope 'selection'（默认）：当前选区中的内嵌图片
 * - scope 'anchor'：指定 §N 段落中的内嵌图片
 * - scope 'all'：整篇文档的所有媒体图片（按文档出现顺序）
 *
 * 返回的 name（image1、image2…）与文档读取时占位符 ![imageN](placeholder)
 * 的编号保持同一文档内顺序对应。
 */
export async function extractImages(options: {
    anchor?: string;
    scope?: ExtractImageScope;
} = {}): Promise<ExtractedImage[]> {
    const scope: ExtractImageScope = options.scope ?? (options.anchor ? 'anchor' : 'selection');

    // scope 'all'：整篇 OOXML 解析媒体
    if (scope === 'all') {
        const ooxml = await Word.run(async (ctx) => {
            const result = ctx.document.body.getOoxml();
            await ctx.sync();
            return result.value;
        });
        const medias = parseMediaImagesInOrder(ooxml);
        const out: ExtractedImage[] = [];
        for (let i = 0; i < medias.length; i++) {
            const path = image.setLazy(`data:image/png;base64,${medias[i].base64}`);
            out.push({ name: `image${i + 1}`, path });
        }
        await flushPendingImages();
        return out;
    }

    // selection / anchor：走 Word API 直取内嵌图片
    return Word.run(async (ctx) => {
        let pictures: Word.InlinePictureCollection;
        if (scope === 'anchor') {
            const anchor = options.anchor;
            if (!anchor || !anchor.startsWith('§')) {
                throw new Error(`Invalid paragraph anchor: ${anchor}`);
            }
            const n = parseInt(anchor.substring(1), 10);
            if (isNaN(n) || n < 1) throw new Error(`Invalid paragraph anchor: ${anchor}`);
            const paragraphs = ctx.document.body.paragraphs;
            paragraphs.load('items');
            await ctx.sync();
            const para = paragraphs.items[n - 1];
            if (!para) throw new Error(`Paragraph ${anchor} not found`);
            pictures = para.getRange(Word.RangeLocation.whole).inlinePictures;
        } else {
            pictures = ctx.document.getSelection().inlinePictures;
        }

        pictures.load('items');
        await ctx.sync();
        const items = pictures.items || [];
        if (items.length === 0) return [];

        // 批量请求 base64，一次 sync
        const results = items.map(p => p.getBase64ImageSrc());
        await ctx.sync();

        const out: ExtractedImage[] = [];
        for (let i = 0; i < items.length; i++) {
            let b64: string = results[i]?.value || '';
            if (!b64) continue;
            if (!b64.startsWith('data:')) {
                b64 = `data:image/png;base64,${b64}`;
            }
            out.push({ name: `image${i + 1}`, path: image.setLazy(b64) });
        }
        await flushPendingImages();
        return out;
    });
}
