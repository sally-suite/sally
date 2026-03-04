import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { parse } from 'ooxml-to-latex'

/**
 * OOXML to Anchored Format Converter
 * 输出格式: [§N|样式] 内容
 * §N 为段落在 body 中的顺序索引（从 1 开始），用于精确定位 Word 段落
 *
 * 示例:
 *   [§1|H1] 第一章 标题
 *   [§2|H2] 1.1 小节
 *   [§3|P] 普通正文
 *   [§4|P|B] 加粗正文
 *   [§5|LB] 无序列表项
 *   [§6|LN] 有序列表项
 *   [§7|TB:3x2]
 *     [§7-R0] 列A | 列B | 列C
 *     [§7-R1] 数据1 | 数据2 | 数据3
 *   [§8|IMG] 图片描述
 */
class OOXMLConverter {
    images: Record<string, string>;
    relationshipMap: Record<string, string>;
    imageCounter: number;
    imageOutputMode: 'base64' | 'skip';

    constructor() {
        this.images = {};
        this.relationshipMap = {};
        this.imageCounter = 1;
        this.imageOutputMode = 'base64';
    }

    setImageMode(mode: 'base64' | 'skip') {
        this.imageOutputMode = mode;
    }

    parseRelationships(relsXml: string) {
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(relsXml, 'text/xml');
            const relationships = doc.getElementsByTagName('Relationship');
            const map: Record<string, string> = {};

            for (let i = 0; i < relationships.length; i++) {
                const rel = relationships[i];
                const id = rel.getAttribute('Id');
                const target = rel.getAttribute('Target');
                const type = rel.getAttribute('Type');

                if (type && type.includes('image')) {
                    if (id && target) {
                        map[id] = target;
                    }
                }
            }

            return map;
        } catch (error) {
            console.error('Parse relationships failed:', error);
            return {};
        }
    }

    async parseFlatOpc(xmlContent: string): Promise<string> {
        try {
            if (!xmlContent || !xmlContent.includes('<pkg:package')) {
                return xmlContent;
            }
            const parser = new DOMParser();
            const doc = parser.parseFromString(xmlContent, 'text/xml');

            const pkgNs = 'http://schemas.microsoft.com/office/2006/xmlPackage';
            const parts = doc.getElementsByTagNameNS(pkgNs, 'part');

            let documentXml = '';
            let relsXml = '';
            this.images = {};

            for (let i = 0; i < parts.length; i++) {
                const part = parts[i];
                const name = part.getAttributeNS(pkgNs, 'name');

                if (name === '/word/document.xml') {
                    const xmlData = part.getElementsByTagNameNS(pkgNs, 'xmlData')[0];
                    if (xmlData) {
                        let contentNode = null;
                        for (let j = 0; j < xmlData.childNodes.length; j++) {
                            if (xmlData.childNodes[j].nodeType === 1) {
                                contentNode = xmlData.childNodes[j];
                                break;
                            }
                        }
                        if (contentNode) {
                            documentXml = new XMLSerializer().serializeToString(contentNode);
                        }
                    }
                }
                else if (name === '/word/_rels/document.xml.rels') {
                    const xmlData = part.getElementsByTagNameNS(pkgNs, 'xmlData')[0];
                    if (xmlData) {
                        let contentNode = null;
                        for (let j = 0; j < xmlData.childNodes.length; j++) {
                            if (xmlData.childNodes[j].nodeType === 1) {
                                contentNode = xmlData.childNodes[j];
                                break;
                            }
                        }
                        if (contentNode) {
                            relsXml = new XMLSerializer().serializeToString(contentNode);
                        }
                    }
                }
                else if (name.startsWith('/word/media/')) {
                    const binaryData = part.getElementsByTagNameNS(pkgNs, 'binaryData')[0];
                    if (binaryData && binaryData.textContent) {
                        const relativePath = name.replace('/word/', '');
                        this.images[relativePath] = binaryData.textContent.replace(/\s+/g, '');
                    }
                }
            }

            if (!documentXml) {
                if (doc.getElementsByTagName('w:document').length > 0) {
                    return xmlContent;
                }
                throw new Error('未找到 document.xml 或有效的 Flat OPC 结构');
            }

            if (relsXml) {
                this.relationshipMap = this.parseRelationships(relsXml);
            }

            return documentXml;

        } catch (error) {
            console.error('Flat OPC parse failed:', error);
            throw new Error(`Flat OPC parse failed: ${error.message}`);
        }
    }

    async convertFromXml(ooxml: string, options: any = {}) {
        if (options.imageMode) {
            this.setImageMode(options.imageMode);
        }
        const documentXml = await this.parseFlatOpc(ooxml);
        return await this.convertToAnchored(documentXml);
    }

    async processImage(embedId: string, altText = '') {
        if (this.imageOutputMode == 'skip') {
            return '';
        }

        if (!this.relationshipMap[embedId]) {
            return `[IMG:not-found] ${altText || ''}`.trim();
        }

        const imagePath = this.relationshipMap[embedId].replace('media/', '');
        const imageBase64 = this.images[imagePath];

        if (!imageBase64) {
            return `[IMG:not-found] ${altText || ''}`.trim();
        }

        this.imageCounter++;

        if (this.imageOutputMode === 'base64') {
            let ext = '.png';
            const match = imagePath.match(/\.(\w+)$/);
            if (match) ext = match[0].toLowerCase();

            const mimeTypes: Record<string, string> = {
                '.png': 'image/png',
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.gif': 'image/gif',
                '.bmp': 'image/bmp',
                '.webp': 'image/webp'
            };
            const mimeType = mimeTypes[ext] || 'image/png';
            // 返回标注 + base64，调用方拼接锚点
            return `data:${mimeType};base64,${imageBase64}`;
        }

        return '';
    }

    extractImageIds(node: any) {
        const blips = node.getElementsByTagName('a:blip');
        const imageIds = [];

        for (let i = 0; i < blips.length; i++) {
            const blip = blips[i];
            const embedId = blip.getAttribute('r:embed') || blip.getAttribute('embed');
            if (embedId) {
                imageIds.push(embedId);
            }
        }

        return imageIds;
    }

    convertOMMLToLatex(mathNode: any) {
        const oMathXml = mathNode.toString();
        const latex = parse(oMathXml);
        return latex;
    }

    processMath(node: any, type = 'inline') {
        const latex = this.convertOMMLToLatex(node);
        if (!latex) return '';

        if (type === 'block') {
            return `$$${latex}$$`;
        }
        return `$${latex}$`;
    }

    /**
     * 提取段落的行内格式修饰
     * 只记录偏离默认值的修饰：B=加粗, I=斜体, U=下划线
     * @returns 修饰字符串，如 "B", "B,I"，无修饰则返回空字符串
     */
    extractInlineFormats(node: any): string {
        const runs = node.getElementsByTagName('w:r');
        const formats = new Set<string>();

        for (let i = 0; i < runs.length; i++) {
            const rPr = runs[i].getElementsByTagName('w:rPr')[0];
            if (!rPr) continue;

            if (rPr.getElementsByTagName('w:b').length > 0) formats.add('B');
            if (rPr.getElementsByTagName('w:i').length > 0) formats.add('I');
            if (rPr.getElementsByTagName('w:u').length > 0) formats.add('U');
        }

        return Array.from(formats).join(',');
    }

    extractParagraphText(node: any) {
        let text = '';
        const children = node.childNodes;

        for (let i = 0; i < children.length; i++) {
            const child = children[i] as any;
            const nodeName = child.nodeName;

            if (nodeName === 'w:r') {
                const textNodes = child.getElementsByTagName('w:t');
                for (let j = 0; j < textNodes.length; j++) {
                    text += textNodes[j].textContent;
                }
            }
            else if (nodeName === 'w:hyperlink') {
                const textNodes = child.getElementsByTagName('w:t');
                for (let j = 0; j < textNodes.length; j++) {
                    text += textNodes[j].textContent;
                }
            }
            else if (nodeName === 'm:oMath') {
                text += this.processMath(child, 'inline');
            }
            else if (nodeName === 'm:oMathPara') {
                const mathNodes = child.getElementsByTagName('m:oMath');
                for (let j = 0; j < mathNodes.length; j++) {
                    text += this.processMath(mathNodes[j], 'block');
                }
            }
        }

        return text;
    }

    extractCellText(cell: Element) {
        let text = '';
        const paragraphs = cell.getElementsByTagName('w:p');

        for (let i = 0; i < paragraphs.length; i++) {
            text += this.extractParagraphText(paragraphs[i]);
            if (i < paragraphs.length - 1) {
                text += ' ';
            }
        }

        return text.trim() || ' ';
    }

    /**
     * 解析表格，每行带锚点 §N-R{行号}
     * @param tableNode - 表格节点
     * @param paragraphIndex - 该表格在 body 中的段落序号
     */
    parseTable(tableNode: Element, paragraphIndex: number) {
        const rows = tableNode.getElementsByTagName('w:tr');
        if (rows.length === 0) return '';

        let result = '';
        const columnCount = rows[0].getElementsByTagName('w:tc').length;

        // 表格声明行
        result += `[§${paragraphIndex}|TB:${columnCount}x${rows.length}]\n`;

        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const cells = row.getElementsByTagName('w:tc');
            const isHeader = i === 0;

            const cellTexts = [];
            for (let j = 0; j < cells.length; j++) {
                cellTexts.push(this.extractCellText(cells[j]));
            }

            const rowTag = isHeader
                ? `[§${paragraphIndex}-R${i}|H]`
                : `[§${paragraphIndex}-R${i}]`;

            result += `  ${rowTag} ${cellTexts.join(' | ')}\n`;
        }

        return result;
    }

    /**
     * 将 OOXML 转换为带锚点格式
     * 每个 body 直接子节点（w:p / w:tbl）按顺序编号
     */
    async convertToAnchored(xmlContent: string) {
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(xmlContent, 'text/xml');

            const body = doc.getElementsByTagName('w:body')[0];
            if (!body) {
                throw new Error('Document content not found');
            }

            let result = '';
            this.imageCounter = 1;

            // §N 从 1 开始，对应 body 直接子节点的顺序
            let paragraphIndex = 0;
            const children = body.childNodes;

            for (let i = 0; i < children.length; i++) {
                const node = children[i] as any;
                if (node.nodeType !== 1) continue;

                paragraphIndex++;
                const nodeName = node.nodeName.replace(/^w:/, '');

                // ── 表格 ──────────────────────────────────────────
                if (nodeName === 'tbl') {
                    result += this.parseTable(node, paragraphIndex) + '\n';
                    continue;
                }

                // ── 块级公式 ──────────────────────────────────────
                if (nodeName === 'm:oMathPara') {
                    const mathNodes = node.getElementsByTagName('m:oMath');
                    let mathText = '';
                    for (let j = 0; j < mathNodes.length; j++) {
                        mathText += this.processMath(mathNodes[j], 'block');
                    }
                    if (mathText) {
                        result += `[§${paragraphIndex}|MATH] ${mathText}\n\n`;
                    }
                    continue;
                }

                // ── 段落 ─────────────────────────────────────────
                if (nodeName === 'p') {
                    const styleNodes = node.getElementsByTagName('w:pStyle');
                    const style = styleNodes.length > 0 ? styleNodes[0].getAttribute('w:val') || '' : '';

                    const numPrNodes = node.getElementsByTagName('w:numPr');
                    const isNumbered = numPrNodes.length > 0;

                    // 行内格式修饰（仅在普通段落中标注）
                    const inlineFmt = this.extractInlineFormats(node);

                    // 处理图片段落
                    const imageIds = this.extractImageIds(node);
                    if (imageIds.length > 0) {
                        for (const embedId of imageIds) {
                            const imgData = await this.processImage(embedId);
                            if (imgData) {
                                result += `[§${paragraphIndex}|IMG] ${imgData}\n\n`;
                            } else {
                                result += `[§${paragraphIndex}|IMG]\n\n`;
                            }
                        }
                        continue;
                    }

                    // 提取文本
                    const text = this.extractParagraphText(node).trim();
                    if (!text) continue;

                    // 映射样式 → 简短标签
                    const styleTag = this.resolveStyleTag(style, isNumbered);

                    // 拼接格式修饰（普通段落才加，标题不加）
                    const isHeading = styleTag.startsWith('H');
                    const fmtSuffix = (!isHeading && inlineFmt) ? `|${inlineFmt}` : '';

                    result += `[§${paragraphIndex}|${styleTag}${fmtSuffix}] ${text}\n\n`;
                }
            }

            return result.trim();
        } catch (error) {
            throw new Error(`Convert to anchored format failed: ${error.message}`);
        }
    }

    /**
     * 将 Word 样式名映射为简短标签
     * H1~H6 = 标题, P = 正文, LB = 无序列表, LN = 有序列表
     */
    resolveStyleTag(style: string, isNumbered: boolean): string {
        const headingMap: Record<string, string> = {
            '1': 'H1', 'Heading1': 'H1', 'heading1': 'H1',
            '2': 'H2', 'Heading2': 'H2', 'heading2': 'H2',
            '3': 'H3', 'Heading3': 'H3', 'heading3': 'H3',
            '4': 'H4', 'Heading4': 'H4', 'heading4': 'H4',
            '5': 'H5', 'Heading5': 'H5', 'heading5': 'H5',
            '6': 'H6', 'Heading6': 'H6', 'heading6': 'H6',
        };

        if (headingMap[style]) return headingMap[style];
        if (isNumbered) return 'LN';
        // 无序列表通常样式名含 List / Bullet
        if (style.toLowerCase().includes('bullet') || style.toLowerCase().includes('list')) return 'LB';

        return 'P';
    }

    reset() {
        this.images = {};
        this.relationshipMap = {};
        this.imageCounter = 1;
    }
}

export default OOXMLConverter;

export async function convertFlatOpcToAnchored(xmlContent: string, options: any = {}) {
    if (!xmlContent || !xmlContent.includes('<pkg:package')) {
        return xmlContent;
    }
    const converter = new OOXMLConverter();
    return await converter.convertFromXml(xmlContent, options);
}