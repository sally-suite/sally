/// <reference types="wps-jsapi-declare" />
/**
 * 文档读取类操作（WPS JS）
 *
 * 负责从文档中读取结构信息（标题层级）等只读操作。
 * 与 only-chat/src/_share/add-on/doc-read.ts 的 getDocumentStructure 对齐。
 */

declare const wps: any;

/**
 * 过滤段落文本：移除特殊字符（单元格结束符 \a、段落标记 \r 等）
 */
function filterParagraphText(para: any): string {
    return String(para?.Range?.Text ?? '')
        .replace(/[\r\x07\a]/g, '')
        .trim();
}

/**
 * 读取文档中已存在的内置标题样式（Title / Heading 1-6）。
 *
 * 用于「快路径」：若文档已经用内置标题样式排版，直接复用其结构（标题 + 各级标题），
 * 避免再走大模型分析。
 *
 * 仅统计正文【顶层段落】（跳过表格内段落，与 ooxml-executor.ts 的
 * buildOOXMLToWPSMapping(false) 的 §N 索引约定一致）。
 *
 * @returns 检测到至少一个内置标题时返回 { title, headings }；否则返回 null（走大模型兜底）。
 */
export const getDocumentStructure = async (): Promise<{
    title: string;
    headings: { level: number; text: string; index: number }[];
} | null> => {
    console.log('[doc-read] getDocumentStructure 开始执行');
    try {
        const doc = window.Application.ActiveDocument;
        console.log('[doc-read] ActiveDocument:', !!doc, doc?.Name ?? '');
        if (!doc) {
            console.warn('[doc-read] 无活动文档，返回 null');
            return null;
        }

        const allParaCount = doc.Paragraphs.Count;
        console.log('[doc-read] 段落总数(含表格内):', allParaCount);

        let title = '';
        const headings: { level: number; text: string; index: number }[] = [];
        let index = 0;
        let skipInTable = 0;
        let skipEmpty = 0;

        for (let i = 1; i <= allParaCount; i++) {
            const para = doc.Paragraphs.Item(i);

            // 跳过表格内段落（12 = wdWithInTable），保证 §N 与顶层段落索引对齐
            let inTable = false;
            try {
                inTable = para.Range.Information(12);
            } catch (e) {
                console.warn(`[doc-read] 段落 ${i} Information(12) 读取失败:`, e);
                inTable = false;
            }
            if (inTable) {
                skipInTable++;
                continue;
            }

            const text = filterParagraphText(para);
            if (!text) {
                skipEmpty++;
                continue;
            }

            // 读取段落样式名（WPS 的 para.Style 返回样式名字符串，也可能是 Style 对象）
            let styleName = '';
            try {
                const style = para.Style;
                console.log(`[doc-read] 段落 ${i} Style 原始值: type=${typeof style}, value=`,
                    typeof style === 'object' && style
                        ? { NameLocal: style.NameLocal, Name: style.Name }
                        : style);
                if (typeof style === 'string') {
                    styleName = style;
                } else if (style) {
                    styleName = String(style.NameLocal || style.Name || '');
                }
            } catch (e) {
                console.warn(`[doc-read] 段落 ${i} Style 读取失败:`, e);
                styleName = '';
            }

            // 归一化：去掉空白/符号，兼容英文 heading1 / h1 / 中文「标题1」「标题 1」
            const norm = styleName.replace(/[^a-z0-9\u4e00-\u9fa5]/gi, '').toLowerCase();
            console.log(`[doc-read] 段落 ${i} styleName="${styleName}" norm="${norm}" text="${text.slice(0, 30)}"`);

            if (norm === 'title' || norm === '标题' || norm === 'documenttitle') {
                if (!title) title = text;
                console.log(`[doc-read] 段落 ${i} 识别为文档标题: "${text}"`);
                continue;
            }

            const m = norm.match(/^heading(\d+)$/) || norm.match(/^h(\d+)$/) || norm.match(/^标题(\d+)$/);
            if (m) {
                const level = parseInt(m[1], 10);
                if (level >= 1 && level <= 6) {
                    headings.push({ level, text, index: index++ });
                    console.log(`[doc-read] 段落 ${i} 识别为 H${level}: "${text}" (index=${index - 1})`);
                } else {
                    console.log(`[doc-read] 段落 ${i} 标题级别越界(${level})，忽略`);
                }
            }
        }

        console.log('[doc-read] 遍历完成:', {
            allParaCount,
            skipInTable,
            skipEmpty,
            title: title || '(无)',
            headingCount: headings.length,
        });

        if (!title && headings.length === 0) {
            console.warn('[doc-read] 未检测到任何内置标题样式，返回 null（走大模型兜底）');
            return null;
        }
        console.log('[doc-read] 返回结构:', JSON.stringify({ title, headings }));
        return { title, headings };
    } catch (e) {
        console.error('[doc-read] getDocumentStructure 异常，返回 null:', e);
        return null;
    }
};
