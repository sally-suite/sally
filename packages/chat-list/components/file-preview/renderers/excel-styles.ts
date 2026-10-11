/**
 * Excel 单元格样式解析（.xlsx 预览用）。
 *
 * SheetJS 社区版不解析字体/填充/边框/对齐（Pro 专属），这里参考 genoffice
 * 的做法（native/xlsx-engine/src/visuals.rs read_styles + univer-sync.ts
 * toUniverStyle）：用 jszip + DOMParser 自己解析 xl/styles.xml，把 cellXfs
 * 索引映射为 Univer 的 IStyleData 内联样式对象，再按 sheet XML 中单元格的
 * s="idx" 属性挂到 cellData 上（uc.s = style 对象，Univer 原生支持）。
 *
 * 支持范围：字体（字号/加粗/斜体/下划线/删除线/字体名/颜色）、solid 填充、
 * 上下左右边框、水平/垂直对齐/换行；数字格式由 SheetJS（cellNF）负责。
 * 颜色支持 rgb / indexed / theme（解析 theme1.xml + tint）。
 *
 * 解析失败静默返回空（fail-open）：样式缺失不影响表格预览。
 */

function dbg(...args: any[]): void {
    try {
        if (typeof localStorage !== 'undefined' && localStorage.getItem('EXCEL_STYLES_DEBUG') === '0') return;
    } catch (e) { /* ignore */ }
    console.log('[excel-styles]', ...args);
}

function localOf(el: Element): string {
    const name = el.localName || el.tagName || '';
    return name.split(':').pop() || '';
}
/** 元素子节点（兼容无 children 属性的 DOM 实现，如 xmldom） */
function elemChildren(el: Element): Element[] {
    const out: Element[] = [];
    const list: any = (el as any).children;
    if (list && typeof list.length === 'number') {
        for (let i = 0; i < list.length; i++) out.push(list[i]);
        return out;
    }
    const nodes = el.childNodes;
    for (let i = 0; i < nodes.length; i++) {
        const n: any = nodes[i];
        if (n && n.nodeType === 1) out.push(n);
    }
    return out;
}

function findByLocal(root: Element, localName: string): Element[] {
    const out: Element[] = [];
    const walk = (el: Element) => {
        if (localOf(el) === localName) out.push(el);
        for (const ch of elemChildren(el)) walk(ch);
    };
    walk(root);
    return out;
}
function firstByLocal(root: Element, localName: string): Element | null {
    return findByLocal(root, localName)[0] || null;
}
function childOf(el: Element | null, localName: string): Element | null {
    if (!el) return null;
    for (const ch of elemChildren(el)) {
        if (localOf(ch) === localName) return ch;
    }
    return null;
}

/** 是否 ZIP（xlsx）：.xls/.csv 不含 OOXML 样式，直接跳过 */
export function isZipBinary(bytes: ArrayBuffer): boolean {
    if (bytes.byteLength < 4) return false;
    const b = new Uint8Array(bytes, 0, 4);
    return b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
}

function normalizePath(baseDir: string, target: string): string {
    if (target.startsWith('/')) return target.slice(1);
    const dir = baseDir.endsWith('/') ? baseDir : `${baseDir}/`;
    const parts = (dir + target).split('/');
    const out: string[] = [];
    for (const part of parts) {
        if (part === '..') out.pop();
        else if (part && part !== '.') out.push(part);
    }
    return out.join('/');
}

async function readXml(zip: any, path: string): Promise<Document | null> {
    const file = zip.file(path);
    if (!file) return null;
    const xml = await file.async('string');
    try {
        return new DOMParser().parseFromString(xml, 'application/xml');
    } catch (e) {
        return null;
    }
}


// ---------------------------------------------------------------------------
// 颜色解析：rgb / indexed / theme + tint
// ---------------------------------------------------------------------------

/** Excel 内置 indexed 颜色表（0-63） */
const INDEXED_COLORS = [
    '000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF',
    '000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF',
    '800000', '008000', '000080', '808000', '800080', '008080', 'C0C0C0', '808080',
    '9999FF', '993366', 'FFFFCC', 'CCFFFF', '660066', 'FF8080', '0066CC', 'CCCCFF',
    '000080', 'FF00FF', 'FFFF00', '00FFFF', '800080', '800000', '008080', '0000FF',
    '00CCFF', 'CCFFFF', 'CCFFCC', 'FFFF99', '99CCFF', 'FF99CC', 'CC99FF', 'FFCC99',
    '3366FF', '33CCCC', '99CC00', 'FFCC00', 'FF9900', 'FF6600', '666699', '969696',
    '003366', '339966', '003300', '333300', '993300', '993366', '333399', '333333'
];

/** theme1.xml clrScheme 里的槽位（规范顺序） */
const THEME_SLOTS = ['dk1', 'lt1', 'dk2', 'lt2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];
/** theme index → 槽位的实际映射（Excel 约定：0=lt1, 1=dk1, 2=lt2, 3=dk2） */
const THEME_SLOT_ORDER = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];

interface ColorContext {
    /** 按 `<color theme="N"/>` 数字索引取色（0=lt1, 1=dk1, 2=lt2, 3=dk2, 4+=accent，0↔1/2↔3 与 clrScheme 文档顺序交换） */
    byIndex: string[];
    /** 按 `<schemeClr val="dk1"/>` 名字取色 */
    byName: Record<string, string>;
}

/** 按 Excel tint 规则（HSL 亮度）调整颜色：tint>0 提亮，tint<0 压暗 */
function applyTint(hex: string, tint: number): string {
    if (!tint) return hex;
    const r = parseInt(hex.slice(0, 2), 16) / 255;
    const g = parseInt(hex.slice(2, 4), 16) / 255;
    const b = parseInt(hex.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
        else if (max === g) h = ((b - r) / d + 2) / 6;
        else h = ((r - g) / d + 4) / 6;
    }
    const lum = tint > 0 ? l * (1 - tint) + tint : l * (1 + tint);
    const hue2rgb = (p: number, q: number, t: number) => {
        let tt = t;
        if (tt < 0) tt += 1;
        if (tt > 1) tt -= 1;
        if (tt < 1 / 6) return p + (q - p) * 6 * tt;
        if (tt < 1 / 2) return q;
        if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
        return p;
    };
    const q = lum < 0.5 ? lum * (1 + s) : lum + s - lum * s;
    const p = 2 * lum - q;
    const to255 = (v: number) => Math.round(Math.min(Math.max(v, 0), 1) * 255).toString(16).padStart(2, '0');
    return `${to255(hue2rgb(p, q, h + 1 / 3))}${to255(hue2rgb(p, q, h))}${to255(hue2rgb(p, q, h - 1 / 3))}`;
}

function parseColorContext(themeDoc: Document | null): ColorContext {
    const byName: Record<string, string> = {};
    const scheme = themeDoc ? firstByLocal(themeDoc.documentElement, 'clrScheme') : null;
    if (scheme) {
        for (const el of elemChildren(scheme)) {
            const slot = localOf(el);
            const srgb = childOf(el, 'srgbClr');
            const sys = childOf(el, 'sysClr');
            if (srgb) {
                const v = (srgb.getAttribute('lastClr') || srgb.getAttribute('val') || '000000').replace('#', '');
                byName[slot] = v.slice(-6).toUpperCase();
            } else if (sys) {
                const v = (sys.getAttribute('lastClr') || sys.getAttribute('val') || '').replace('#', '');
                byName[slot] = v === 'window' ? 'FFFFFF' : v === 'windowText' ? '000000' : v.slice(-6).toUpperCase();
            }
        }
    }
    // 数字 theme index 与 clrScheme 文档顺序在 0↔1、2↔3 上互换（xlsx 规范约定，见 genoffice visuals.rs ColorContext 注释）
    const byIndex = THEME_SLOT_ORDER.map((slot) => byName[slot] || '000000');
    return { byIndex, byName };
}

const isHex6 = (v: string): boolean => /^[0-9a-fA-F]{6}$/.test(v);

/** 解析颜色定义元素（<color>/<fgColor>/<bgColor> 等）→ HEX（无 #），失败返回 null */
function resolveColor(el: Element | null, ctx: ColorContext): string | null {
    if (!el) return null;
    const srgb = childOf(el, 'srgbClr');
    if (srgb) {
        const hex = (srgb.getAttribute('val') || '').replace('#', '').slice(-6);
        if (!isHex6(hex)) return null;
        const tint = Number(srgb.getAttribute('tint')) || 0;
        return applyTint(hex.toUpperCase(), tint);
    }
    const sys = childOf(el, 'sysClr');
    if (sys) {
        const v = (sys.getAttribute('lastClr') || sys.getAttribute('val') || '').replace('#', '').slice(-6);
        return isHex6(v) ? v.toUpperCase() : null;
    }
    const scheme = childOf(el, 'schemeClr');
    if (scheme) {
        const val = scheme.getAttribute('val') || '';
        const base = ctx.byName[val]
            ?? (Number.isFinite(Number(val)) ? (ctx.byIndex[Number(val)] || null) : null);
        if (base) {
            const tint = Number(scheme.getAttribute('tint')) || 0;
            return applyTint(base, tint);
        }
        return null;
    }
    const prst = childOf(el, 'prstClr');
    if (prst) return resolveColor(prst, ctx);
    const indexedEl = childOf(el, 'indexedClr');
    if (indexedEl) {
        const i = Number(indexedEl.getAttribute('val'));
        return i >= 0 && i < INDEXED_COLORS.length ? INDEXED_COLORS[i] : null;
    }
    // 属性形式：<color theme="4" tint="0.4"/>（openpyxl 等生成的文件最常用）
    const themeIdx = Number(el.getAttribute('theme'));
    if (Number.isFinite(themeIdx) && themeIdx >= 0 && themeIdx < ctx.byIndex.length) {
        const base = ctx.byIndex[themeIdx] || '000000';
        const tint = Number(el.getAttribute('tint')) || 0;
        return applyTint(base, tint);
    }
    const rgb = el.getAttribute('rgb');
    if (rgb) {
        const hex = rgb.replace('#', '').slice(-6);
        if (isHex6(hex)) return hex.toUpperCase();
    }
    const idx = Number(el.getAttribute('indexed'));
    if (Number.isFinite(idx) && idx >= 0 && idx < INDEXED_COLORS.length) return INDEXED_COLORS[idx];
    return null;
}
// ---------------------------------------------------------------------------
// styles.xml → Univer IStyleData
// ---------------------------------------------------------------------------

/** OOXML 边框样式 → Univer BorderStyleTypes（枚举值为同名小写字符串） */
function mapBorderLine(style: string): string | null {
    switch (style) {
        case 'thin': return 'thin';
        case 'medium': return 'medium';
        case 'thick': return 'thick';
        case 'dashed': return 'dashed';
        case 'dotted': return 'dotted';
        case 'double': return 'double';
        case 'hair': return 'hair';
        case 'mediumDashed': return 'mediumDashed';
        case 'dashDot': return 'dashDot';
        case 'mediumDashDot': return 'mediumDashDot';
        case 'dashDotDot': return 'dashDotDot';
        case 'mediumDashDotDot': return 'mediumDashDotDot';
        case 'slantDashDot': return 'slantDashDot';
        default: return null;
    }
}

function mapHAlign(v: string): string | undefined {
    if (v === 'left' || v === 'center' || v === 'right' || v === 'justify' || v === 'distributed') return v;
    return undefined;
}
function mapVAlign(v: string): string | undefined {
    if (v === 'top' || v === 'bottom') return v;
    if (v === 'center' || v === 'justify' || v === 'distributed') return 'middle';
    return undefined;
}

interface StyleTables {
    fonts: Array<{ fs?: number; ff?: string; bl: boolean; it: boolean; ul: boolean; st: boolean; cl: string | null }>;
    fills: Array<string | null>;
    borders: Array<Record<string, any>>;
    xfs: Array<any>;
}

function parseStyleTables(doc: Document, ctx: ColorContext): StyleTables {
    const root = doc.documentElement;
    const fonts = findByLocal(root, 'font').map((font) => {
        const sz = Number(childOf(font, 'sz')?.getAttribute('val'));
        const name = childOf(font, 'name')?.getAttribute('val')
            || childOf(font, 'rFont')?.getAttribute('val') || undefined;
        return {
            fs: Number.isFinite(sz) && sz > 0 ? sz : undefined,
            ff: name || undefined,
            bl: !!childOf(font, 'b'),
            it: !!childOf(font, 'i'),
            ul: !!childOf(font, 'u'),
            st: !!childOf(font, 'strike'),
            cl: resolveColor(childOf(font, 'color'), ctx)
        };
    });
    const fills = findByLocal(root, 'fill').map((fill) => {
        const pf = childOf(fill, 'patternFill');
        if (!pf || (pf.getAttribute('patternType') || '') !== 'solid') return null;
        return resolveColor(childOf(pf, 'fgColor'), ctx);
    });
    const borders = findByLocal(root, 'border').map((border) => {
        const side = (name: string) => {
            const el = childOf(border, name);
            if (!el) return null;
            const style = mapBorderLine(el.getAttribute('style') || '');
            if (!style) return null;
            return { s: style, cl: { rgb: withHash(resolveColor(childOf(el, 'color'), ctx) || '000000') } };
        };
        return { t: side('top'), b: side('bottom'), l: side('left'), r: side('right') };
    });
    const cellXfs = firstByLocal(root, 'cellXfs');
    const xfs = (cellXfs ? findByLocal(cellXfs, 'xf') : []).map((xf) => ({
        fontId: Number(xf.getAttribute('fontId')) || 0,
        fillId: Number(xf.getAttribute('fillId')) || 0,
        borderId: Number(xf.getAttribute('borderId')) || 0,
        applyFont: xf.getAttribute('applyFont') !== '0',
        applyFill: xf.getAttribute('applyFill') !== '0',
        applyBorder: xf.getAttribute('applyBorder') !== '0',
        alignment: childOf(xf, 'alignment')
    }));
    return { fonts, fills, borders, xfs };
}

/** Univer 颜色需要 #RRGGBB 形式 */
function withHash(hex: string): string {
    return hex.startsWith('#') ? hex : `#${hex}`;
}

/** 单个 cellXf → Univer 内联样式对象（无有效样式返回 null） */
function xfToUniverStyle(xf: any, tables: StyleTables): any | null {
    const style: any = {};
    if (xf.applyFont) {
        const font = tables.fonts[xf.fontId];
        if (font) {
            if (font.fs !== undefined) style.fs = font.fs;
            if (font.ff) style.ff = font.ff;
            if (font.bl) style.bl = 1;
            if (font.it) style.it = 1;
            if (font.ul) style.ul = { s: 1 };
            if (font.st) style.st = { s: 1 };
            if (font.cl) style.cl = { rgb: withHash(font.cl) };
        }
    }
    if (xf.applyFill) {
        const fill = tables.fills[xf.fillId];
        if (fill) style.bg = { rgb: withHash(fill) };
    }
    if (xf.applyBorder) {
        const border = tables.borders[xf.borderId];
        if (border) {
            const bd: any = {};
            if (border.t) bd.t = border.t;
            if (border.b) bd.b = border.b;
            if (border.l) bd.l = border.l;
            if (border.r) bd.r = border.r;
            if (Object.keys(bd).length > 0) style.bd = bd;
        }
    }
    const align = xf.alignment;
    if (align) {
        const ht = mapHAlign(align.getAttribute('horizontal') || '');
        if (ht) style.ht = ht;
        const vt = mapVAlign(align.getAttribute('vertical') || '');
        if (vt) style.vt = vt;
        if (align.getAttribute('wrapText') === '1') style.tb = 1; // WrapStrategy.WRAP
    }
    return Object.keys(style).length > 0 ? style : null;
}

// ---------------------------------------------------------------------------
// Excel 内置表格样式（TableStyleLight/Medium/Dark）近似还原
// 移植自 genoffice lib.rs table_style_palette + univer-sync.ts applyTableBanding：
// 内置表格样式不在 styles.xml 里，文件只有样式名，用真实主题 accent 色近似画
// 表头色带 + 隔行条纹（只给没有显式底色的单元格上色）
// ---------------------------------------------------------------------------

/** Office 默认 accent 调色板（theme1.xml 缺失时的兜底） */
const DEFAULT_ACCENTS = ['4472C4', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47'];

export interface XlsxTable {
    sheetName: string;
    range: { startRow: number; startColumn: number; endRow: number; endColumn: number };
    headerRowCount: number;
    showRowStripes: boolean;
    headerFill: string | null;
    headerFontColor: string | null;
    stripeFill: string | null;
}

/** "A1:D10" → 0 基行列范围 */
function parseAreaReference(ref: string): XlsxTable['range'] | null {
    const m = /^([A-Za-z]+)([0-9]+):([A-Za-z]+)([0-9]+)$/.exec(ref.trim());
    if (!m) return null;
    const a = decodeA1(m[1] + m[2]);
    const b = decodeA1(m[3] + m[4]);
    if (!a || !b) return null;
    return {
        startRow: Math.min(a.row, b.row),
        startColumn: Math.min(a.column, b.column),
        endRow: Math.max(a.row, b.row),
        endColumn: Math.max(a.column, b.column)
    };
}

function hexOf(rgb: string): string {
    return `#${rgb}`;
}

/** 主题 accent 色（1-6）：byIndex 布局为 [lt1, dk1, lt2, dk2, accent1-6, ...] */
function themeAccent(ctx: ColorContext, accent: number): string {
    return ctx.byIndex[3 + accent] || DEFAULT_ACCENTS[accent - 1] || '4472C4';
}

/** 近似内置表格样式家族的配色（表头填充/表头字色/条纹填充） */
function tableStylePalette(styleName: string | null, ctx: ColorContext): { headerFill: string | null; headerFontColor: string | null; stripeFill: string | null } {
    const name = styleName || 'TableStyleMedium2';
    let family = 'medium';
    let number = 2;
    const light = /^TableStyleLight(\d+)$/.exec(name);
    const medium = /^TableStyleMedium(\d+)$/.exec(name);
    const dark = /^TableStyleDark(\d+)$/.exec(name);
    if (light) { family = 'light'; number = Number(light[1]) || 1; }
    else if (medium) { family = 'medium'; number = Number(medium[1]) || 2; }
    else if (dark) { family = 'dark'; number = Number(dark[1]) || 1; }
    else if (!/^TableStyle/.test(name)) { return { headerFill: null, headerFontColor: null, stripeFill: null }; }

    const accentIndex = Math.max(number - 1, 0) % 7; // 0 = 中性灰
    const base = accentIndex === 0 ? '808080' : themeAccent(ctx, accentIndex);
    const variant = Math.floor(Math.max(number - 1, 0) / 7);
    if (family === 'light') {
        const stripe = hexOf(applyTint(base, 0.85));
        if (variant === 1) {
            return { headerFill: hexOf(base), headerFontColor: '#FFFFFF', stripeFill: stripe };
        }
        // Light 1-7 / 15-21：无填充、accent 色加粗表头
        return { headerFill: null, headerFontColor: hexOf(base), stripeFill: stripe };
    }
    if (family === 'dark') {
        return {
            headerFill: hexOf(applyTint(base, -0.25)),
            headerFontColor: '#FFFFFF',
            stripeFill: hexOf(applyTint(base, 0.4))
        };
    }
    // medium：variant 2（Medium 15-21）表头加深
    const header = variant === 2 ? hexOf(applyTint(base, -0.25)) : hexOf(base);
    return { headerFill: header, headerFontColor: '#FFFFFF', stripeFill: hexOf(applyTint(base, 0.8)) };
}

/**
 * 把表格样式（表头色带 + 隔行条纹）合并进 cellStyles：
 * 只影响没有显式底色（bg）的单元格；已有样式的单元格只补缺，不覆盖。
 */
export function mergeTableBanding(
    cellStyles: Record<string, Record<string, any>>,
    tables: XlsxTable[]
): void {
    for (const table of tables) {
        const cellStyle = cellStyles[table.sheetName];
        if (!cellStyle) continue;
        const { range } = table;
        const headerFill = table.headerFill;
        const headerFont = headerFill ? (table.headerFontColor || '#FFFFFF') : (table.headerFontColor || '#333333');
        const stripeFill = table.stripeFill || '#D9E1F2';
        const dataStartRow = range.startRow + table.headerRowCount;
        for (let row = range.startRow; row <= range.endRow; row++) {
            const isHeader = row < dataStartRow;
            const isStripe = !isHeader && table.showRowStripes && (row - dataStartRow) % 2 === 1;
            if (!isHeader && !isStripe) continue;
            for (let col = range.startColumn; col <= range.endColumn; col++) {
                // col → A1
                let colName = '';
                let c = col + 1;
                while (c > 0) {
                    colName = String.fromCharCode(65 + ((c - 1) % 26)) + colName;
                    c = Math.floor((c - 1) / 26);
                }
                const addr = `${colName}${row + 1}`;
                const existing = cellStyle[addr];
                if (existing?.bg) continue; // 显式底色优先
                if (isHeader) {
                    cellStyle[addr] = {
                        ...(existing || {}),
                        ...(headerFill ? { bg: { rgb: headerFill } } : {}),
                        cl: { rgb: headerFill ? headerFont : headerFont },
                        bl: 1
                    };
                } else {
                    cellStyle[addr] = { ...(existing || {}), bg: { rgb: stripeFill } };
                }
            }
        }
    }
}

// ---------------------------------------------------------------------------
// workbook 创建后回放样式（参考 genoffice univer-sync.ts 的做法：
// cellData 里的内联样式不保证渲染，样式统一通过 Facade Range API 回放）
// ---------------------------------------------------------------------------

/** A1 → {row, column}（0 基） */
function decodeA1(addr: string): { row: number; column: number } | null {
    const m = /^([A-Za-z]+)([0-9]+)$/.exec(addr);
    if (!m) return null;
    let column = 0;
    for (const ch of m[1].toUpperCase()) column = column * 26 + (ch.charCodeAt(0) - 64);
    return { row: Number(m[2]) - 1, column: column - 1 };
}

/**
 * 把 parseExcelCellStyles 的结果回放到已创建的 Univer workbook 上。
 * 同一行内连续且样式相同的单元格合并为一次 setValues 调用。
 */
export function applyCellStylesToWorkbook(workbook: any, styleMap: Record<string, Record<string, any>>): void {
    if (!workbook || !styleMap) return;
    try {
        const sheets: any[] = workbook.getSheets?.() || [];
        for (const sheet of sheets) {
            const cellStyle = styleMap[sheet.getSheetName?.()];
            if (!cellStyle) continue;
            // 按行组织
            const rows = new Map<number, Array<{ col: number; style: any; key: string }>>();
            for (const [addr, style] of Object.entries(cellStyle)) {
                const dec = decodeA1(addr);
                if (!dec) continue;
                const key = JSON.stringify(style);
                if (!rows.has(dec.row)) rows.set(dec.row, []);
                rows.get(dec.row)!.push({ col: dec.column, style, key });
            }
            for (const [row, cells] of rows) {
                cells.sort((a, b) => a.col - b.col);
                let i = 0;
                while (i < cells.length) {
                    let j = i;
                    // 连续列且样式相同 → 合并为一次调用
                    while (j + 1 < cells.length
                        && cells[j + 1].col === cells[j].col + 1
                        && cells[j + 1].key === cells[i].key) j++;
                    const len = j - i + 1;
                    try {
                        const range = sheet.getRange(row, cells[i].col, 1, len);
                        range.setValues([Array.from({ length: len }, () => ({ s: cells[i].style }))]);
                    } catch (e) {
                        // 单格兜底
                        for (let k = i; k <= j; k++) {
                            try { sheet.getRange(row, cells[k].col).setValue({ s: cells[k].style }); } catch (e2) { /* ignore */ }
                        }
                    }
                    i = j + 1;
                }
            }
        }
    } catch (e) {
        console.warn('[excel-styles] apply to workbook failed (fail-open):', e);
    }
}
/**
 * 解析 xlsx，返回 sheetName → { 'A1': Univer 内联样式对象 } 的映射。
 * 空单元格带样式（只有边框/底色）也会返回。
 */
export async function parseExcelCellStyles(bytes: ArrayBuffer): Promise<{ cellStyles: Record<string, Record<string, any>>; tables: XlsxTable[] }> {
    const empty = { cellStyles: {} as Record<string, Record<string, any>>, tables: [] as XlsxTable[] };
    if (!isZipBinary(bytes)) return empty;
    try {
        const JSZip = (await import('jszip')).default;
        const zip = await JSZip.loadAsync(bytes);

        const stylesDoc = await readXml(zip, 'xl/styles.xml');
        if (!stylesDoc) {
            dbg('skip: no xl/styles.xml');
            return empty;
        }
        const ctx = parseColorContext(await readXml(zip, 'xl/theme/theme1.xml'));
        const tables = parseStyleTables(stylesDoc, ctx);
        dbg('styles parsed: fonts', tables.fonts.length, 'fills', tables.fills.length,
            'borders', tables.borders.length, 'cellXfs', tables.xfs.length);

        // sheet 名 → worksheet 文件（顺序与 SheetJS wb.SheetNames 一致）
        const wbDoc = await readXml(zip, 'xl/workbook.xml');
        const wbRels = await readXml(zip, 'xl/_rels/workbook.xml.rels');
        if (!wbDoc || !wbRels) return empty;
        const relTargets = new Map<string, string>();
        findByLocal(wbRels.documentElement, 'Relationship').forEach((rel) => {
            relTargets.set(rel.getAttribute('Id') || '', normalizePath('xl', rel.getAttribute('Target') || ''));
        });
        const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
        const sheetEntries: Array<{ name: string; path: string }> = [];
        findByLocal(wbDoc.documentElement, 'sheet').forEach((sheet) => {
            const rid = sheet.getAttributeNS(R_NS, 'id') || sheet.getAttribute('r:id') || '';
            const target = relTargets.get(rid);
            if (target) sheetEntries.push({ name: sheet.getAttribute('name') || '', path: target });
        });

        const result: Record<string, Record<string, any>> = {};
        const tableList: XlsxTable[] = [];
        for (const entry of sheetEntries) {
            const file = zip.file(entry.path);
            if (!file) continue;
            const xml = await file.async('string');
            const cellStyle: Record<string, any> = {};
            // 大文件用正则抽取 <c r="A1" s="N">（比 DOMParser 快且省内存）；
            // 属性顺序不固定，先抓整段属性再分别提取 r= 与 s=
            const cellRe = /<c\b([^>]*?)(?:\/>|>)/g;
            let m: RegExpExecArray | null;
            while ((m = cellRe.exec(xml)) !== null) {
                const attrs = m[1];
                const rMatch = /\br="([A-Za-z]+[0-9]+)"/.exec(attrs);
                const sMatch = /\bs="(\d+)"/.exec(attrs);
                if (!rMatch || !sMatch) continue;
                const xf = tables.xfs[Number(sMatch[1])];
                if (!xf) continue;
                const style = xfToUniverStyle(xf, tables);
                if (style) cellStyle[rMatch[1]] = style;
            }
            if (Object.keys(cellStyle).length > 0) {
                result[entry.name] = cellStyle;
                dbg(`sheet "${entry.name}": ${Object.keys(cellStyle).length} styled cells`);
            }

            // sheet → 内置表格样式（xl/tables/tableN.xml，经 sheet rels 关联）
            try {
                const sheetDir = entry.path.replace(/[^/]+$/, '');
                const sheetRels = await readXml(zip, `${sheetDir}_rels/${entry.path.split('/').pop()}.rels`);
                if (sheetRels) {
                    const tablePaths = findByLocal(sheetRels.documentElement, 'Relationship')
                        .filter((rel) => (rel.getAttribute('Type') || '').endsWith('/table'))
                        .map((rel) => normalizePath(sheetDir, rel.getAttribute('Target') || ''))
                        .filter(Boolean);
                    for (const tablePath of tablePaths) {
                        const tableDoc = await readXml(zip, tablePath);
                        if (!tableDoc) continue;
                        const tableEl = firstByLocal(tableDoc.documentElement, 'table');
                        if (!tableEl) continue;
                        const range = parseAreaReference(tableEl.getAttribute('ref') || '');
                        if (!range) continue;
                        const styleInfo = firstByLocal(tableEl, 'tableStyleInfo');
                        const styleName = styleInfo?.getAttribute('name') || null;
                        const showRowStripes = styleInfo
                            ? ['1', 'true'].includes(styleInfo.getAttribute('showRowStripes') || '')
                            : true;
                        const palette = tableStylePalette(styleName, ctx);
                        tableList.push({
                            sheetName: entry.name,
                            range,
                            headerRowCount: Number(tableEl.getAttribute('headerRowCount')) || 1,
                            showRowStripes,
                            ...palette
                        });
                        dbg(`sheet "${entry.name}": table ${tableEl.getAttribute('ref')} style=${styleName}`,
                            JSON.stringify(palette));
                    }
                }
            } catch (e) {
                dbg('table parse skipped:', e);
            }
        }
        return { cellStyles: result, tables: tableList };
    } catch (e) {
        console.warn('[excel-styles] parse failed (fail-open):', e);
        return empty;
    }
}

