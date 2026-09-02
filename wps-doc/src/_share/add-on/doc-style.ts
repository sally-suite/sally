/// <reference types="wps-jsapi-declare" />
/**
 * 文档样式类操作（WPS JS）
 *
 * 对齐 only-chat/src/_share/add-on/doc-style.ts 的接口：
 *   setTitleStyle / setParagraphStyle / setTableStyle / setListStyle / setImageStyle
 *
 * 实现约定（与 ooxml-executor.ts 一致）：
 *   - 只遍历正文【顶层段落】（doc.Paragraphs + Range.Information(12) 跳过表格内段落）；
 *   - 颜色用 BGR 整数（r | g<<8 | b<<16）；
 *   - 倍数行距用 LineSpacingRule = 5（wdLineSpaceMultiple）+ LinesToPoints 换算；
 *   - 段落格式写在 para.Format，字符格式写在 para.Range.Font。
 */

import { ParagraphStyle, ListStyle } from 'chat-list/types/api/doc';
import { TableStyle as BuiltinTableStyle } from 'chat-list/types/table-styles';

declare const wps: any;

// ─────────────────────────────────────────────
// 工具函数
// ─────────────────────────────────────────────

/** WPS 对齐枚举：wdAlignParagraphLeft/Center/Right/Justify */
const ALIGNMENT_MAP: Record<string, number> = {
    left: 0,
    start: 0,
    center: 1,
    right: 2,
    end: 2,
    justify: 3,
    both: 3,
};

/** '#RRGGBB' / 'RRGGBB' → BGR 整数（WPS Font.Color / Shading 用） */
function hexToBgr(color: string): number | null {
    if (typeof color !== 'string') return null;
    let hex = color.trim().replace(/^#/, '');
    if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null;
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return r | (g << 8) | (b << 16);
}

/** 判断字重是否为“加粗” */
function isBoldWeight(weight?: string): boolean {
    if (!weight) return false;
    const w = String(weight).trim().toLowerCase();
    return w === 'bold' || w === 'bolder' || w === '700' || w === '800' || w === '900';
}

/** 过滤段落文本（去掉 \r / \a / \x07） */
function filterParagraphText(para: any): string {
    return String(para?.Range?.Text ?? '')
        .replace(/[\r\x07\a]/g, '')
        .trim();
}

/** 读取段落样式名（兼容 WPS 返回字符串或 Style 对象两种情况） */
function readStyleName(para: any): string {
    try {
        const style = para.Style;
        if (typeof style === 'string') return style;
        if (style) return String(style.NameLocal || style.Name || '');
    } catch (e) { /* 忽略 */ }
    return '';
}

/** 判断段落是否为标题样式（Title / Heading N / 标题 N / 副标题，或大纲级别为标题级） */
function isHeadingParagraph(para: any): boolean {
    const styleName = readStyleName(para);
    const isHeadingStyle = /^标题\s*\d?$/.test(styleName)
        || /^heading\s*\d?$/i.test(styleName)
        || styleName === '标题'
        || styleName === '副标题';
    if (isHeadingStyle) return true;

    // 兜底：WPS 大纲级别 1-9 为标题级（10 = 正文文本）
    try {
        const outlineLevel = para.OutlineLevel;
        if (typeof outlineLevel === 'number' && outlineLevel >= 1 && outlineLevel <= 9) return true;
    } catch (e) { /* 忽略 */ }
    return false;
}

/**
 * 强制重绘（与 ooxml-executor.ts 的 forceRepaint 一致）：
 * WPS 下直接改 Format/Font 后画面可能不立即刷新（需鼠标滑过才更新），
 * 通过 Collapse + Select 制造一次选区变化触发重绘。
 */
async function forceRepaint(items: any[]): Promise<void> {
    try {
        const target = items.filter(Boolean).at(-1);
        if (target && target.Range) {
            target.Range.Collapse(1);
            target.Range.Select();
            return;
        }
        // 兜底：光标落到文档开头
        const sel = window.Application.Selection;
        sel.Collapse(1);
        sel.Select();
    } catch { }
}

/**
 * 遍历正文顶层段落（跳过表格内段落），返回段落对象数组 */
function collectDocParagraphs(doc: any): any[] {
    const out: any[] = [];
    const allParaCount = doc.Paragraphs.Count;
    for (let i = 1; i <= allParaCount; i++) {
        const para = doc.Paragraphs.Item(i);
        try {
            // 12 = wdWithInTable
            if (para.Range.Information(12)) continue;
        } catch (e) { /* 读取失败按顶层处理 */ }
        out.push(para);
    }
    return out;
}

/** 缩进换算：characters 单位按字号近似换算成磅 */
function indentToPoints(value: number | undefined, unit: 'characters' | 'points' | undefined, fontSize: number): number | undefined {
    if (value == null) return undefined;
    if (unit === 'characters') {
        return value * (fontSize > 0 ? fontSize : 10.5);
    }
    return value;
}

/** 标题级别 → WPS 内置样式名（中文名，与 insertTitle / ooxml-executor 一致） */
function headingStyleName(level: number): string {
    if (level === 0) return '标题';
    if (level === 0.5) return '副标题';
    return `标题 ${level}`;
}

/** 样式名归一化：trim、合并空白、忽略大小写 */
function normalizeStyleName(name: string): string {
    return String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * 编号保护：判断段落是否已经是目标标题样式。
 * 段落已是目标样式时，setTitleStyle 应跳过样式赋值（WPS 下样式赋值同样可能
 * 连带清掉段落原有的自动列表编号 "1. 2."），只更新字体/间距/对齐等直接格式。
 * 同时兼容中文样式名（标题/标题 N/副标题）与英文名（Title/Heading N）。
 */
function isSameHeadingStyle(para: any, level: number): boolean {
    const actual = normalizeStyleName(readStyleName(para));
    if (!actual) return false;
    const candidates = [headingStyleName(level)];
    if (level === 0) {
        candidates.push('title');
    } else if (level !== 0.5) {
        candidates.push(`heading ${level}`);
    }
    return candidates.some((name) => normalizeStyleName(name) === actual);
}

/**
 * 把段落样式属性应用到单个 WPS 段落（标题/正文/列表共用）。
 * 单位约定：
 *   - fontSize / spacingBefore/After / firstLineIndent / leftIndent: 磅(pt)
 *   - lineSpacing: lineSpacingUnit === 'points' 时为磅；否则为倍数（默认 lines）
 */
function applyParagraphStyle(para: any, opts: {
    fontSize?: number;
    fontFamily?: string;
    isBold?: boolean;
    color?: string;
    alignment?: string;
    spacingBefore?: number;
    spacingAfter?: number;
    lineSpacing?: number;
    lineSpacingUnit?: 'lines' | 'points';
    firstLineIndent?: number;
    leftIndent?: number;
}, logTag = ''): void {
    const font = para.Range.Font;
    const fmt = para.Format;

    // 对齐最先、独立设置：避免同块内字体/颜色等属性抛错导致对齐被静默跳过
    if (opts.alignment && ALIGNMENT_MAP[opts.alignment] !== undefined) {
        try {
            fmt.Alignment = ALIGNMENT_MAP[opts.alignment];
            const actual = fmt.Alignment;
            console.log(`[doc-style] ${logTag} 对齐: 目标=${ALIGNMENT_MAP[opts.alignment]}(${opts.alignment}) 实际=${actual}`);
            if (Number(actual) !== Number(ALIGNMENT_MAP[opts.alignment])) {
                console.warn(`[doc-style] ${logTag} 对齐设置未生效`);
            }
        } catch (e) {
            console.warn(`[doc-style] ${logTag} 设置对齐失败:`, e);
        }
    }

    try {
        if (opts.fontSize != null && opts.fontSize > 0) font.Size = opts.fontSize;
        if (opts.fontFamily) font.Name = opts.fontFamily;
        if (opts.isBold != null) font.Bold = opts.isBold ? 1 : 0;
        if (opts.color) {
            const bgr = hexToBgr(opts.color);
            if (bgr != null) font.Color = bgr;
        }
        if (opts.spacingBefore != null) fmt.SpaceBefore = opts.spacingBefore;
        if (opts.spacingAfter != null) fmt.SpaceAfter = opts.spacingAfter;

        if (opts.lineSpacing != null && opts.lineSpacing > 0) {
            if (opts.lineSpacingUnit === 'points') {
                fmt.LineSpacingRule = 4; // wdLineSpaceExactly
                fmt.LineSpacing = opts.lineSpacing;
            } else {
                // 倍数行距：1倍≈12磅，2倍≈24磅（与 ooxml-executor 实测一致）
                fmt.LineSpacingRule = 5; // wdLineSpaceMultiple
                fmt.LineSpacing = window.Application.LinesToPoints(opts.lineSpacing);
            }
        }

        if (opts.firstLineIndent != null) fmt.FirstLineIndent = opts.firstLineIndent;
        if (opts.leftIndent != null) fmt.LeftIndent = opts.leftIndent;
    } catch (e) {
        console.warn(`[doc-style] ${logTag} 应用段落样式属性失败:`, e);
    }
}

// ─────────────────────────────────────────────
// setTitleStyle
// ─────────────────────────────────────────────

type TitleStyleOptions = {
    level: number;
    fontSize: number;
    lineSpacing: number;
    lineSpacingUnit?: 'lines' | 'points';
    fontFamily: string;
    spacingBefore: number;
    spacingAfter: number;
    spacingUnit?: 'lines' | 'points';
    fontWeight: string;
    color: string;
    textAlignment?: 'left' | 'center' | 'right' | 'justify';
};

/**
 * 设置标题样式：对文本匹配 headerText（归一化空白后包含匹配）的段落应用标题样式。
 * headerText 为空时直接跳过（防止误把标题样式刷到整篇正文）。
 */
export const setTitleStyle = async (headerText: string, options: TitleStyleOptions): Promise<void> => {
    const text = (headerText || '').trim();
    console.log('[doc-style] setTitleStyle 入口:', { headerText: text, level: options.level });
    if (!text) {
        console.warn('[doc-style] setTitleStyle headerText 为空，跳过');
        return;
    }

    const doc = window.Application.ActiveDocument;
    const paragraphs = collectDocParagraphs(doc);
    const target = text.replace(/\s+/g, '');

    const styleProps = {
        fontSize: options.fontSize,
        fontFamily: options.fontFamily,
        isBold: isBoldWeight(options.fontWeight),
        color: options.color,
        alignment: options.textAlignment,
        spacingBefore: options.spacingBefore,
        spacingAfter: options.spacingAfter,
        lineSpacing: options.lineSpacing,
        lineSpacingUnit: options.lineSpacingUnit,
    };

    let applied = false;
    // 先精确匹配（归一化后相等），找不到再降级为包含匹配，避免正文里提到标题文字的句子被误中
    let matchedPara: any = null;
    let matchedReason = '';
    for (const para of paragraphs) {
        const raw = filterParagraphText(para);
        if (!raw) continue;
        const norm = raw.replace(/\s+/g, '');
        if (norm === target) {
            matchedPara = para;
            matchedReason = 'exact';
            break;
        }
        if (!matchedPara && norm.indexOf(target) !== -1) {
            matchedPara = para;
            matchedReason = 'contains';
        }
    }
    if (matchedPara) {
        const styleName = headingStyleName(options.level);
        if (isSameHeadingStyle(matchedPara, options.level)) {
            // 编号保护：段落已是目标标题样式，跳过样式赋值以保留原有自动列表编号，
            // 仅更新字体/间距/对齐等直接格式
            console.log(`[doc-style] setTitleStyle 段落已是目标标题样式("${styleName}")，跳过样式赋值以保留编号 文本="${filterParagraphText(matchedPara).slice(0, 30)}"`);
        } else {
            try {
                // 先应用内置标题样式（结构上标记为标题），再覆盖精细属性
                matchedPara.Style = styleName;
                // 校验样式是否设置成功（WPS 可能静默失败或样式名不存在）
                const actual = readStyleName(matchedPara);
                console.log(`[doc-style] setTitleStyle (${matchedReason}) 目标样式="${styleName}" 实际样式="${actual}" 文本="${filterParagraphText(matchedPara).slice(0, 30)}"`);
                if (!/^标题|^heading|title|副标题/i.test(actual)) {
                    console.warn(`[doc-style] setTitleStyle 内置样式设置后校验不符，尝试英文样式名`);
                    try {
                        matchedPara.Style = options.level === 0 ? 'Title' : `Heading ${options.level}`;
                        console.log(`[doc-style] setTitleStyle 英文样式名设置后实际样式="${readStyleName(matchedPara)}"`);
                    } catch (e) { /* 忽略 */ }
                }
            } catch (e) {
                console.warn(`[doc-style] setTitleStyle 设置内置样式失败(${headingStyleName(options.level)}):`, e);
            }
        }
        applyParagraphStyle(matchedPara, styleProps, 'setTitleStyle');
        applied = true;
    }
    if (!applied) {
        console.warn('[doc-style] setTitleStyle 未找到匹配段落:', text);
    } else {
        await forceRepaint([matchedPara]);
    }
};

// ─────────────────────────────────────────────
// setParagraphStyle
// ─────────────────────────────────────────────

/**
 * 设置段落样式：对文档所有（非空、非标题、非表格内）段落应用样式。
 */
export const setParagraphStyle = async (options: ParagraphStyle): Promise<void> => {
    console.log('[doc-style] setParagraphStyle 入口:', JSON.stringify(options));
    const doc = window.Application.ActiveDocument;
    const paragraphs = collectDocParagraphs(doc);

    const styleProps = {
        fontSize: options.fontSize,
        fontFamily: options.fontFamily,
        isBold: isBoldWeight(options.fontWeight),
        color: options.color,
        alignment: options.textAlignment,
        spacingBefore: options.spacingBefore,
        spacingAfter: options.spacingAfter,
        lineSpacing: options.lineSpacing,
        lineSpacingUnit: options.lineSpacingUnit,
        firstLineIndent: indentToPoints(options.firstLineIndent, options.firstLineIndentUnit, options.fontSize),
    };

    let applied = 0;
    const appliedParas: any[] = [];
    for (const para of paragraphs) {
        if (isHeadingParagraph(para)) continue;
        const text = filterParagraphText(para);
        if (options.skipEmptyParagraphs && !text) continue;
        applyParagraphStyle(para, styleProps, 'setParagraphStyle');
        appliedParas.push(para);
        applied++;
    }
    console.log(`[doc-style] setParagraphStyle 完成: 共 ${paragraphs.length} 个顶层段落，应用 ${applied} 个`);
    await forceRepaint(appliedParas);
};

// ─────────────────────────────────────────────
// setTableStyle
// ─────────────────────────────────────────────

/**
 * 设置表格样式：对文档所有表格应用内置表格样式（边框 / 底纹 / 表头加粗与字体色）。
 *
 * WPS 实现：
 *   - 边框：cell.Borders.Item(side)（-1=Top, -2=Left, -3=Bottom, -4=Right），
 *     LineStyle: 0=none / 1=single / 7=double；LineWidth 单位为 1/8 磅（与预设 size 一致）；
 *     Color 为 BGR 整数。
 *   - 底纹：cell.Shading.BackgroundPatternColor = BGR 整数；无底色显式设白色清除残留。
 */
export const setTableStyle = async (options: { theme?: string; config?: BuiltinTableStyle }): Promise<void> => {
    const config = options?.config;
    console.log('[doc-style] setTableStyle 入口:', JSON.stringify({
        theme: options?.theme,
        hasConfig: !!config,
    }));
    if (!config) return;

    const doc = window.Application.ActiveDocument;
    const tableCount = doc.Tables.Count;
    console.log('[doc-style] setTableStyle 表格数:', tableCount);

    const borders = config.borders || {};
    const cells = config.cells || {};
    const dataRows = cells.dataRows || {};

    // 边框类型映射：single→1, double→7, thick→1(加粗靠 size), nil/none→0
    const toLineStyle = (type?: string): number => {
        switch (type) {
            case 'nil':
            case 'none': return 0;
            case 'double': return 7; // wdLineStyleDouble
            default: return 1;       // wdLineStyleSingle
        }
    };

    // 哨兵：预设未声明某边 = "清除该边框"，避免上一样式残留（如 GRID → THREE_LINE 左右框线残留）
    const NIL_BORDER = { type: 'nil' } as const;

    // WPS 颜色常量：wdColorAutomatic，表示“无填充/自动颜色”，比硬写白色更可靠
    const WPS_COLOR_AUTOMATIC = -16777216;

    const applyCellBg = (cell: any, color?: string) => {
        try {
            // 先重置底纹图案，防止原有 Texture 与颜色叠加渲染出深色
            cell.Shading.Texture = 0;
            const bgr = color ? hexToBgr(color) : null;
            // 无底色/非法颜色时用 Automatic（真正的“无填充”），而不是硬写白色
            cell.Shading.BackgroundPatternColor = bgr != null ? bgr : WPS_COLOR_AUTOMATIC;
            console.log(`[doc-style] setTableStyle 底纹: color="${color || ''}" → 实际值=${cell.Shading.BackgroundPatternColor}`);
        } catch (e) {
            console.warn('[doc-style] setTableStyle 底纹失败:', e);
        }
    };

    const applyCellBorder = (cell: any, sideIndex: number, bd: any, label: string) => {
        if (!bd) return;
        try {
            const border = cell.Borders.Item(sideIndex);
            const lineStyle = toLineStyle(bd.type);
            if (lineStyle === 0) {
                border.LineStyle = 0;
                // 同时把颜色复位为 Automatic，避免残留
                border.Color = WPS_COLOR_AUTOMATIC;
                return;
            }
            border.LineStyle = lineStyle;
            // 预设 size 单位即 1/8 磅，WPS LineWidth 同单位，直接使用
            if (typeof bd.size === 'number' && bd.size > 0) {
                border.LineWidth = bd.size;
            }
            const bgr = hexToBgr(bd.color || '000000');
            if (bgr != null) border.Color = bgr;
        } catch (e) {
            console.warn(`[doc-style] setTableStyle 边框失败 ${label}:`, e);
        }
    };

    for (let ti = 1; ti <= tableCount; ti++) {
        const table = doc.Tables.Item(ti);
        let rows = 0;
        try {
            rows = table.Rows.Count;
        } catch (e) {
            console.warn(`[doc-style] setTableStyle 表 ${ti} 行数读取失败(可能含合并单元格):`, e);
            continue;
        }

        for (let r = 1; r <= rows; r++) {
            let row: any;
            try {
                row = table.Rows.Item(r);
            } catch (e) {
                console.warn(`[doc-style] setTableStyle 表 ${ti} 行 ${r} 获取失败(垂直合并):`, e);
                continue;
            }

            let colCount = 0;
            try {
                colCount = row.Cells.Count;
            } catch (e) { /* 合并行降级为逐格访问 */ }

            for (let c = 1; c <= colCount; c++) {
                let cell: any;
                try {
                    cell = row.Cells.Item(c);
                } catch (e) {
                    continue;
                }

                const isHeader = r === 1;
                const isLastRow = r === rows;
                const isFirstCol = c === 1;
                const isLastCol = c === colCount;

                // WPS Borders 索引：-1=Top, -2=Left, -3=Bottom, -4=Right
                applyCellBorder(cell, -1, isHeader
                    ? (borders.headerTop ?? borders.outer ?? NIL_BORDER)
                    : (borders.innerHorizontal ?? NIL_BORDER), `T${ti}-R${r}-C${c}-Top`);
                applyCellBorder(cell, -3, isLastRow
                    ? (borders.tableBottom ?? borders.innerHorizontal ?? NIL_BORDER)
                    : isHeader ? (borders.headerBottom ?? borders.innerHorizontal ?? NIL_BORDER) : (borders.innerHorizontal ?? NIL_BORDER), `T${ti}-R${r}-C${c}-Bottom`);
                applyCellBorder(cell, -2, isFirstCol
                    ? (borders.outer ?? NIL_BORDER)
                    : (borders.innerVertical ?? NIL_BORDER), `T${ti}-R${r}-C${c}-Left`);
                applyCellBorder(cell, -4, isLastCol
                    ? (borders.outer ?? NIL_BORDER)
                    : (borders.innerVertical ?? NIL_BORDER), `T${ti}-R${r}-C${c}-Right`);

                // 底纹与字体
                if (isHeader) {
                    const h = cells.header;
                    applyCellBg(cell, h?.backgroundColor);
                    if (h) {
                        try {
                            const paras = cell.Range.Paragraphs;
                            for (let pi = 1; pi <= paras.Count; pi++) {
                                const p = paras.Item(pi);
                                if (h.bold) p.Range.Font.Bold = 1;
                                const fc = hexToBgr(h.fontColor || '');
                                if (fc != null) p.Range.Font.Color = fc;
                            }
                        } catch (e) {
                            console.warn(`[doc-style] setTableStyle 表头字体失败 T${ti}:`, e);
                        }
                    }
                } else {
                    let rowStyle;
                    if (dataRows.odd && dataRows.even) {
                        rowStyle = r % 2 === 0 ? dataRows.odd : dataRows.even;
                    } else {
                        rowStyle = dataRows.default;
                    }
                    applyCellBg(cell, rowStyle?.backgroundColor);
                    if (rowStyle?.fontColor) {
                        try {
                            const fc = hexToBgr(rowStyle.fontColor);
                            if (fc != null) cell.Range.Font.Color = fc;
                        } catch (e) { /* 忽略 */ }
                    }
                }
            }
        }
    }
    console.log('[doc-style] setTableStyle 完成');
    // 重绘：取最后一个表格触发一次选区变化
    try {
        if (tableCount > 0) await forceRepaint([doc.Tables.Item(tableCount)]);
    } catch { }
};

// ─────────────────────────────────────────────
// setListStyle
// ─────────────────────────────────────────────

/**
 * 设置列表样式（尽力实现）。
 *
 * 与 ONLYOFFICE 版一致：不做列表编号重排，只对文档所有顶层段落应用文字样式，
 * 并支持左缩进（leftIndentUnit === 'characters' 时按字号近似换算为磅）。
 */
export const setListStyle = async (options: ListStyle): Promise<void> => {
    console.log('[doc-style] setListStyle 入口:', JSON.stringify(options));
    const doc = window.Application.ActiveDocument;
    const paragraphs = collectDocParagraphs(doc);

    const styleProps = {
        fontSize: options.fontSize,
        fontFamily: options.fontFamily,
        isBold: isBoldWeight(options.fontWeight),
        color: options.color,
        alignment: options.textAlignment,
        spacingBefore: options.spacingBefore,
        spacingAfter: options.spacingAfter,
        lineSpacing: options.lineSpacing,
        lineSpacingUnit: options.lineSpacingUnit,
        leftIndent: indentToPoints(options.leftIndent, options.leftIndentUnit, options.fontSize),
    };

    let applied = 0;
    for (const para of paragraphs) {
        applyParagraphStyle(para, styleProps, 'setListStyle');
        applied++;
    }
    console.log(`[doc-style] setListStyle 完成: 应用 ${applied} 个段落`);
    await forceRepaint(paragraphs);
};

// ─────────────────────────────────────────────
// setImageStyle
// ─────────────────────────────────────────────

/**
 * 设置图片样式：对齐方式 / 尺寸 / 题注。
 *
 * 说明：width/height 入参为像素(px)，1px = 0.75pt，换算后赋给 InlineShape 的
 * Width/Height（WPS 单位为磅）。对齐方式作用于图片所在段落的段落对齐。
 */
export const setImageStyle = async (option: {
    alignment: 'left' | 'center' | 'right';
    width?: number;
    height?: number;
    caption?: boolean;
}): Promise<void> => {
    console.log('[doc-style] setImageStyle 入口:', JSON.stringify(option));
    const doc = window.Application.ActiveDocument;
    const shapes = doc.InlineShapes;
    const count = shapes.Count;
    console.log('[doc-style] setImageStyle 内嵌图片数:', count);

    const alignment = ALIGNMENT_MAP[option.alignment] ?? 0;
    // px → pt
    const widthPt = option.width ? option.width * 0.75 : undefined;
    const heightPt = option.height ? option.height * 0.75 : undefined;

    // 定位图片所在段落：优先 doc.Range(start,start) 方式（WPS 下更可靠），
    // 失败再降级 shape.Range.Paragraphs；带日志避免静默失败
    const getParagraphOfShape = (shape: any, index: number): any | null => {
        try {
            const start = shape.Range.Start;
            const para = doc.Range(start, start).Paragraphs.Item(1);
            if (para) return para;
        } catch (e) {
            console.warn(`[doc-style] setImageStyle 图片 #${index} 定位段落(方式1)失败:`, e);
        }
        try {
            const para = shape.Range.Paragraphs.Item(1);
            if (para) return para;
        } catch (e) {
            console.warn(`[doc-style] setImageStyle 图片 #${index} 定位段落(方式2)失败:`, e);
        }
        return null;
    };

    const repaintParas: any[] = [];

    for (let i = 1; i <= count; i++) {
        try {
            const shape = shapes.Item(i);
            if (widthPt && heightPt) {
                shape.LockAspectRatio = 0;
                shape.Width = widthPt;
                shape.Height = heightPt;
            }
            // 对齐方式：作用于图片所在段落
            const para = getParagraphOfShape(shape, i);
            repaintParas.push(para);
            if (para) {
                try {
                    para.Format.Alignment = alignment;
                    const actual = para.Format.Alignment;
                    console.log(`[doc-style] setImageStyle 图片 #${i} 对齐: 目标=${alignment}(${option.alignment}) 实际=${actual}`);
                    if (Number(actual) !== Number(alignment)) {
                        console.warn(`[doc-style] setImageStyle 图片 #${i} 对齐设置未生效`);
                    }
                } catch (e) {
                    console.warn(`[doc-style] setImageStyle 图片 #${i} 设置对齐失败:`, e);
                }
            } else {
                console.warn(`[doc-style] setImageStyle 图片 #${i} 未找到所在段落，对齐跳过`);
            }

            // 题注：图片所在段落之后插入“图 N”（尽力实现）
            if (option.caption) {
                try {
                    const range = shape.Range;
                    const insertRange = doc.Range(range.End, range.End);
                    insertRange.InsertAfter('\r图 ' + i);
                    const capPara = doc.Range(range.End, insertRange.End).Paragraphs.Item(1);
                    capPara.Format.Alignment = 1; // center
                } catch (e) {
                    console.warn(`[doc-style] setImageStyle 题注插入失败 #${i}:`, e);
                }
            }
        } catch (e) {
            console.warn(`[doc-style] setImageStyle 图片 #${i} 处理失败:`, e);
        }
    }
    console.log('[doc-style] setImageStyle 完成');
    await forceRepaint(repaintParas);
};

