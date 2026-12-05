import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';

/**
 * Word(.docx) 模板样式解析服务。
 * 上传的模板文件会被保留，同时从中提取 Title / Heading1-4 / Normal 样式，
 * 生成 ai-format 插件所需的初始配置 JSON（PresetConfig.elements）。
 * 解析失败时返回 null，由调用方回退到默认配置，不影响管理端保存。
 */

export interface ParsedDocxStyles {
    config: Record<string, any>;
}

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

// 与插件内置预设保持一致的结构兜底值
const BASE_TEXT_STYLE = {
    fontSize: 12,
    lineHeight: 1.5,
    fontFamily: 'SimSun',
    spacingBefore: 0,
    spacingAfter: 6,
    color: '#000000',
};

function text(node: any, tag: string, attr = 'w:val'): string | null {
    const els = node.getElementsByTagNameNS(W_NS, tag);
    if (!els || els.length === 0) return null;
    const v = els.item(0).getAttribute(attr);
    return v || null;
}

function num(node: any, tag: string, attr = 'w:val'): number | null {
    const v = text(node, tag, attr);
    if (v === null) return null;
    const n = parseFloat(v);
    return isNaN(n) ? null : n;
}

function hexColor(v: string | null): string | undefined {
    if (!v || v === 'auto') return undefined;
    let c = v.replace('#', '');
    if (c.length === 3) c = c.split('').map((ch) => ch + ch).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(c)) return undefined;
    return '#' + c.toLowerCase();
}

function parseStyle(styleNode: any): Record<string, any> | null {
    const pPr = styleNode.getElementsByTagNameNS(W_NS, 'pPr').item(0);
    const rPr = styleNode.getElementsByTagNameNS(W_NS, 'rPr').item(0);

    const result: Record<string, any> = {};

    if (rPr) {
        // 字号：w:sz 单位为半磅
        const sz = num(rPr, 'sz');
        if (sz && sz > 0) result.fontSize = sz / 2;

        // 颜色
        const color = hexColor(text(rPr, 'color'));
        if (color) result.color = color;

        // 字体
        const fonts = rPr.getElementsByTagNameNS(W_NS, 'rFonts').item(0);
        if (fonts) {
            const family = fonts.getAttribute('w:ascii') || fonts.getAttribute('w:eastAsia');
            if (family) result.fontFamily = family;
        }

        // 加粗
        const b = rPr.getElementsByTagNameNS(W_NS, 'b').item(0);
        if (b) {
            const v = b.getAttribute('w:val');
            result.fontWeight = v === '0' || v === 'false' ? 'normal' : 'bold';
        }
    }

    if (pPr) {
        // 行距：w:spacing w:line，单位 1/240 行
        const spacing = pPr.getElementsByTagNameNS(W_NS, 'spacing').item(0);
        if (spacing) {
            const line = parseFloat(spacing.getAttribute('w:line') || '');
            const lineRule = spacing.getAttribute('w:lineRule');
            if (!isNaN(line) && line > 0) {
                if (lineRule === 'exact' || lineRule === 'atLeast') {
                    // 固定值（twip）→ 相对 12pt 字号的近似倍数
                    result.lineHeight = Math.round(((line / 20) / 12) * 100) / 100;
                } else {
                    result.lineHeight = Math.round((line / 240) * 100) / 100;
                }
            }
            const before = parseFloat(spacing.getAttribute('w:before') || '');
            if (!isNaN(before)) result.spacingBefore = Math.round(before / 20);
            const after = parseFloat(spacing.getAttribute('w:after') || '');
            if (!isNaN(after)) result.spacingAfter = Math.round(after / 20);
        }

        // 对齐
        const jc = text(pPr, 'jc');
        if (jc === 'left' || jc === 'start') result.textAlignment = 'left';
        else if (jc === 'right' || jc === 'end') result.textAlignment = 'right';
        else if (jc === 'center') result.textAlignment = 'center';

        // 首行缩进：优先 chars（字符单位 1/100），否则 twips
        const ind = pPr.getElementsByTagNameNS(W_NS, 'ind').item(0);
        if (ind) {
            const chars = parseFloat(ind.getAttribute('w:firstLineChars') || '');
            if (!isNaN(chars) && chars > 0) {
                result.textIndent = chars / 100;
                result.textIndentUnit = 'char';
            } else {
                const twips = parseFloat(ind.getAttribute('w:firstLine') || '');
                if (!isNaN(twips) && twips > 0) {
                    result.textIndent = Math.round(twips / 20);
                    result.textIndentUnit = 'pt';
                }
            }
        }
    }

    return Object.keys(result).length > 0 ? { ...BASE_TEXT_STYLE, ...result } : null;
}

// docx 内部样式 id → 插件 elements 键
const STYLE_ID_MAP: Record<string, string> = {
    title: 'title',
    heading1: 'H1',
    heading2: 'H2',
    heading3: 'H3',
    heading4: 'H4',
    normal: 'paragraph',
};

/**
 * 解析 .docx 缓冲区，提取样式生成初始配置。
 * elements 中解析不到的键使用 BASE 兜底，保证结构完整。
 */
export async function parseDocxTemplate(buffer: Buffer): Promise<ParsedDocxStyles | null> {
    try {
        const zip = await JSZip.loadAsync(new Uint8Array(buffer) as any);
        const stylesFile = zip.file('word/styles.xml');
        if (!stylesFile) return null;
        const xml = await stylesFile.async('string');
        const doc = new DOMParser().parseFromString(xml, 'text/xml');

        const elements: Record<string, any> = {
            title: { ...BASE_TEXT_STYLE, fontSize: 20, fontWeight: 'bold', textAlignment: 'center' },
            H1: { ...BASE_TEXT_STYLE, fontSize: 16, fontWeight: 'bold' },
            H2: { ...BASE_TEXT_STYLE, fontSize: 14, fontWeight: 'bold' },
            H3: { ...BASE_TEXT_STYLE, fontSize: 13, fontWeight: 'bold' },
            H4: { ...BASE_TEXT_STYLE, fontSize: 12 },
            paragraph: { ...BASE_TEXT_STYLE },
            image: { alignment: 'center' },
        };

        const styles = doc.getElementsByTagNameNS(W_NS, 'style');
        for (let i = 0; i < styles.length; i++) {
            const node = styles.item(i);
            if (!node) continue;
            const styleId = (node.getAttribute('w:styleId') || '').toLowerCase();
            const key = STYLE_ID_MAP[styleId];
            if (!key) continue;
            const parsed = parseStyle(node);
            if (parsed) elements[key] = parsed;
        }

        // 标题样式若模板中未设置加粗，默认加粗
        for (const key of ['title', 'H1', 'H2', 'H3']) {
            if (!elements[key].fontWeight) elements[key].fontWeight = 'bold';
        }

        return { config: elements };
    } catch (err) {
        console.error('Failed to parse docx template:', err);
        return null;
    }
}