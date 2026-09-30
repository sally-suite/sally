import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { parse as parseOMML } from './omml-to-latex'

/**
 * OOXML to Markdown Converter
 * 支持将 Word DOCX Flat OPC XML 转换为 Markdown 格式
 */
export interface OOXMLConverterOptions {
    imageMode?: 'base64' | 'skip';
    onProcessImage?: (data: {
        base64: string,
        path: string,
        mimeType: string,
        imageName: string
    }) => Promise<string>;
}

export interface CommentData {
    id: string;
    text: string;
    author?: string;
    date?: string;
}

class OOXMLConverter {
    images: Record<string, string>;
    relationshipMap: Record<string, string>;
    imageCounter: number;
    bookmarkCounter: number;
    listNumberingMap: Map<string, number>; // 跟踪每个列表的当前编号 (numId -> 当前编号)
    currentListItemNumber: number | null; // 当前列表项的编号（在处理列表项时设置）
    imageOutputMode: 'base64' | 'skip';
    onProcessImage?: OOXMLConverterOptions['onProcessImage'];
    commentsMap: Record<string, CommentData>;

    constructor() {
        this.images = {};
        this.relationshipMap = {};
        this.imageCounter = 1;
        this.bookmarkCounter = 1;
        this.listNumberingMap = new Map();
        this.currentListItemNumber = null;
        this.imageOutputMode = 'base64'; // 'base64' | 'skip'
        this.commentsMap = {};
    }

    /**
     * 设置图片输出模式
     * @param {string} mode - 'base64' | 'skip'
     */
    setImageMode(mode: 'base64' | 'skip') {
        this.imageOutputMode = mode;
    }

    /**
     * 解析关系文件
     * @param {string} relsXml - relationships XML 内容
     * @returns {Object} 关系映射对象
     */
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

    /**
     * 解析批注文件
     * @param {string} commentsXml - comments XML 内容
     * @returns {Object} 批注映射对象
     */
    parseComments(commentsXml: string): Record<string, CommentData> {
        if (!commentsXml) return {};
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(commentsXml, 'text/xml');
            const comments = doc.getElementsByTagName('w:comment');
            const map: Record<string, CommentData> = {};

            for (let i = 0; i < comments.length; i++) {
                const comment = comments[i];
                const id = comment.getAttribute('w:id');
                const author = comment.getAttribute('w:author');
                const date = comment.getAttribute('w:date');

                let text = '';
                const tNodes = comment.getElementsByTagName('w:t');
                for (let j = 0; j < tNodes.length; j++) {
                    text += tNodes[j].textContent || '';
                }

                if (id) {
                    map[id] = { id, text, author: author || undefined, date: date || undefined };
                }
            }

            return map;
        } catch (error) {
            console.error('Parse comments failed:', error);
            return {};
        }
    }

    /**
     * 解析 Flat OPC XML 格式
     * @param {string} xmlContent - Flat OPC XML 内容
     * @returns {string} document.xml 的内容
     */
    async parseFlatOpc(xmlContent: string): Promise<string> {
        try {
            if (!xmlContent || !xmlContent.includes('<pkg:package')) {
                return xmlContent;
            }
            const parser = new DOMParser();
            const doc = parser.parseFromString(xmlContent, 'text/xml');

            // 命名空间
            const pkgNs = 'http://schemas.microsoft.com/office/2006/xmlPackage';
            const parts = doc.getElementsByTagNameNS(pkgNs, 'part');

            let documentXml = '';
            let relsXml = '';
            let commentsXml = '';
            this.images = {};

            for (let i = 0; i < parts.length; i++) {
                const part = parts[i];
                const name = part.getAttributeNS(pkgNs, 'name');

                // 提取 document.xml
                if (name === '/word/document.xml') {
                    const xmlData = part.getElementsByTagNameNS(pkgNs, 'xmlData')[0];
                    if (xmlData) {
                        // XMLData 包含实际的 XML 内容，我们需要序列化其子节点
                        // 通常 xmlData 下直接就是 w:document
                        // 获取 xmlData 下的第一个 Element 节点
                        let contentNode = null;
                        for (let j = 0; j < xmlData.childNodes.length; j++) {
                            if (xmlData.childNodes[j].nodeType === 1) { // Element node
                                contentNode = xmlData.childNodes[j];
                                break;
                            }
                        }

                        if (contentNode) {
                            // 序列化整个节点
                            documentXml = new XMLSerializer().serializeToString(contentNode);
                        }
                    }
                }
                // 提取 relationships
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
                // 提取批注
                else if (name === '/word/comments.xml') {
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
                            commentsXml = new XMLSerializer().serializeToString(contentNode);
                        }
                    }
                }
                // 提取图片
                else if (name.startsWith('/word/media/')) {
                    const binaryData = part.getElementsByTagNameNS(pkgNs, 'binaryData')[0];
                    if (binaryData && binaryData.textContent) {
                        // const buffer = Buffer.from(binaryData.textContent, 'base64');
                        const relativePath = name.replace('/word/', ''); // media/image1.png
                        this.images[relativePath] = binaryData.textContent.replace(/\s+/g, '');
                    }
                }
            }

            if (!documentXml) {
                // 如果没有找到 part，尝试直接解析是否是 document.xml (简单容错)
                if (doc.getElementsByTagName('w:document').length > 0) {
                    return xmlContent;
                }
                throw new Error('未找到 document.xml 或有效的 Flat OPC 结构');
            }

            if (relsXml) {
                this.relationshipMap = this.parseRelationships(relsXml);
            }

            if (commentsXml) {
                this.commentsMap = this.parseComments(commentsXml);
            }

            return documentXml;

        } catch (error) {
            console.error('Flat OPC parse failed:', error);
            throw new Error(`Flat OPC parse failed: ${error.message}`);
        }
    }

    /**
     * 从 Flat OPC XML 字符串转换
     * @param {string} ooxml - OOXML 字符串
     * @param {OOXMLConverterOptions} options - 转换选项
     */
    async convertFromXml(ooxml: string, options: OOXMLConverterOptions = {}) {
        if (options.imageMode) {
            this.setImageMode(options.imageMode);
        }
        if (options.onProcessImage) {
            this.onProcessImage = options.onProcessImage;
        }
        const documentXml = await this.parseFlatOpc(ooxml);
        return await this.convertToMarkdown(documentXml);
    }

    /**
     * 处理图片引用
     * @param {string} embedId - 嵌入ID
     * @param {string} altText - 替代文本
     * @returns {string} Markdown 图片语法
     */
    async processImage(embedId: string, altText = '') {

        if (this.imageOutputMode === 'skip') {
            return '';
        }

        if (!this.relationshipMap[embedId]) {
            return `![${altText || 'Image'}](Image not found)`;
        }
        const imagePath = this.relationshipMap[embedId];
        const imageBase64 = this.images[imagePath];

        if (!imageBase64) {
            return `![${altText || 'Image'}](Image not found)`;
        }

        const imageName = `image${this.imageCounter}`;
        this.imageCounter++;

        // 提取后缀和 MIME 类型
        let ext = '.png';
        const match = imagePath.match(/\.(\w+)$/);
        if (match) {
            ext = match[0].toLowerCase();
        }

        const mimeTypes: Record<string, string> = {
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.gif': 'image/gif',
            '.bmp': 'image/bmp',
            '.webp': 'image/webp'
        };
        const mimeType = mimeTypes[ext] || 'image/png';

        // 如果提供了自定义处理器，优先使用
        if (this.onProcessImage) {
            try {
                const url = await this.onProcessImage({
                    base64: `data:${mimeType};base64,${imageBase64}`,
                    path: imagePath,
                    mimeType,
                    imageName
                });
                console.log(url)
                return `![${altText || imageName}](${url})`;
            } catch (error) {
                console.error('Custom image processing failed:', error);
                // 失败后回退到默认逻辑
            }
        }

        switch (this.imageOutputMode) {
            case 'base64': {
                return `![${altText || imageName}](data:${mimeType};base64,${imageBase64})`;
            }

            default:
                return `![${altText || imageName}](图片)`;
        }
    }

    /**
     * 提取段落中的图片信息
     * @param {Element} node - 段落节点
     * @returns {Array} 图片嵌入ID数组
     */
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

    /**
     * 将 OMML (Office Math ML) 转换为 LaTeX
     * @param {Element} mathNode - m:oMath 节点
     * @returns {string} LaTeX 代码
     */
    convertOMMLToLatex(mathNode: any) {
        // 前端浏览器环境下节点有 toString() 且存在全局 DOMParser；
        // Node (@xmldom/xmldom) 节点没有 toString()，必须用 XMLSerializer，
        // 且 omml-to-latex 需要显式传入 DOMParser。
        const oMathXml = new XMLSerializer().serializeToString(mathNode);
        const latex = parseOMML(oMathXml, { DOMParser } as any);
        return latex;
    }

    /**
     * 处理数学公式
     * @param {Element} node - m:oMath 节点
     * @param {string} type - 'inline' | 'block'
     * @returns {string} Markdown 公式
     */
    processMath(node: any, type = 'inline') {
        const latex = this.convertOMMLToLatex(node);
        if (!latex) return '';

        if (type === 'block') {
            return `\n\\[\n${latex}\n\\]\n`;
        }
        return ` \\(${latex}\\) `;
    }

    /**
     * 字段解析（交叉引用 REF/PAGEREF）
     * 从 fldChar(begin) 开始，向后扫描收集完整字段组
     * 返回占位符字符串和下一个处理位置
     * 
     * 支持两种字段格式：
     *   简单字段: begin → instrText → separate → w:t(缓存值) → end
     *   复杂字段: begin → instrText → end（无 separate，无缓存）
     */
    private extractField(
        children: ArrayLike<Node>,
        beginIndex: number
    ): { placeholder: string; nextIndex: number } | null {

        let instrText = '';
        let cacheText = '';
        let inCache = false;   // separate 之后进入缓存区
        let depth = 1;         // 处理嵌套字段（理论上交叉引用不嵌套，保险起见）
        let j = beginIndex + 1;

        while (j < children.length && depth > 0) {
            const run = children[j] as any;
            if (run.nodeName !== 'w:r') { j++; continue; }

            const fc = run.getElementsByTagName('w:fldChar')[0];
            const instr = run.getElementsByTagName('w:instrText')[0];
            const wt = run.getElementsByTagName('w:t')[0];

            if (fc) {
                const type = fc.getAttribute('w:fldCharType');
                if (type === 'begin') depth++;
                else if (type === 'separate') inCache = true;
                else if (type === 'end') {
                    depth--;
                    if (depth === 0) { j++; break; }
                }
            } else if (instr) {
                instrText += instr.textContent ?? '';
            } else if (wt && inCache) {
                cacheText += wt.textContent ?? '';
            }

            j++;
        }

        // 只处理 REF / PAGEREF 类型的字段，其余（如 NUMPAGES、DATE 等）跳过，输出缓存值
        const trimmed = instrText.trim();
        const refMatch = trimmed.match(/^(REF|PAGEREF)\s+(\S+)/i);

        if (!refMatch) {
            // 非交叉引用字段，直接输出缓存文字（保持原有行为）
            return {
                placeholder: cacheText,
                nextIndex: j,
            };
        }

        const refType = refMatch[1].toUpperCase();   // REF 或 PAGEREF
        const bookmarkName = refMatch[2];
        const display = cacheText || bookmarkName;

        // 输出占位符，格式: {REF:书签名:"缓存值"}
        // PAGEREF 加上类型标注，方便还原时区分
        const placeholder = refType === 'PAGEREF'
            ? `{PAGEREF:${bookmarkName}:"${display}"}`
            : `{REF:${bookmarkName}:"${display}"}`;

        return { placeholder, nextIndex: j };
    }

    /**
     * 提取段落文本（包含内联公式、交叉引用和书签）
     * @param {Element} node - 段落节点
     * @param {number | null} listItemNumber - 当前列表项编号（如果是列表项）
     * @returns {string} 提取的文本
     */
    extractParagraphText(node: any, listItemNumber: number | null = null) {
        let text = '';
        const children = node.childNodes;
        let i = 0;

        // 如果是列表项，使用该列表项的编号作为书签编号
        let bookmarkNumToUse: number | null = listItemNumber;

        while (i < children.length) {
            const child = children[i] as any;
            const nodeName = child.nodeName;

            // ── 检测书签开始 ────────────────────────
            if (nodeName === 'w:bookmarkStart') {
                const bookmarkName = child.getAttribute('w:name') || '';
                if (bookmarkName) {
                    let num: number;
                    if (bookmarkNumToUse !== null) {
                        // 使用列表项编号
                        num = bookmarkNumToUse;
                        bookmarkNumToUse = null; // 只第一个书签使用列表编号
                    } else {
                        // 使用全局计数器
                        num = this.bookmarkCounter++;
                    }
                    text += `{MARK:${bookmarkName}:${num}}`;
                }
                i++;
                continue;
            }

            // ── 检测评论开始 ────────────────────────
            if (nodeName === 'w:commentRangeStart') {
                const id = child.getAttribute('w:id');
                if (id) {
                    const commentData = this.commentsMap[id];
                    if (commentData) {
                        let attrs = `id="${id}"`;
                        if (commentData.author) attrs += ` author="${commentData.author}"`;
                        if (commentData.date) attrs += ` date="${commentData.date}"`;
                        if (commentData.text) {
                            const escapedText = commentData.text.replace(/"/g, '&quot;');
                            attrs += ` text="${escapedText}"`;
                        }
                        text += `<comment ${attrs}>`;
                    } else {
                        text += `<comment id="${id}">`;
                    }
                }
                i++;
                continue;
            }

            // ── 检测评论结束 ────────────────────────
            if (nodeName === 'w:commentRangeEnd') {
                const id = child.getAttribute('w:id');
                if (id) {
                    text += `</comment>`;
                }
                i++;
                continue;
            }

            if (nodeName === 'w:r') {
                // ── 检测是否是字段 begin ────────────────────────
                const fldChar = child.getElementsByTagName('w:fldChar')[0];
                if (fldChar && fldChar.getAttribute('w:fldCharType') === 'begin') {
                    // 向后扫描，收集完整字段组
                    const fieldResult = this.extractField(children, i);
                    if (fieldResult) {
                        text += fieldResult.placeholder;
                        i = fieldResult.nextIndex;
                        continue;
                    }
                    // 识别失败，跳过 begin 这个 run
                    i++;
                    continue;
                }

                // ── 跳过非 begin 的 fldChar run（separate/end 的残留）────────
                if (fldChar) { i++; continue; }

                // ── 普通 run ────────────────────────────────────
                const textNodes = child.getElementsByTagName('w:t');
                let runText = '';
                for (let j = 0; j < textNodes.length; j++) {
                    runText += textNodes[j].textContent ?? '';
                }

                if (runText) {
                    const rPr = child.getElementsByTagName('w:rPr')[0];
                    if (rPr) {
                        const bold = rPr.getElementsByTagName('w:b').length > 0;
                        const italic = rPr.getElementsByTagName('w:i').length > 0;
                        const uNodes = rPr.getElementsByTagName('w:u');
                        const underline = uNodes.length > 0;
                        const strike = rPr.getElementsByTagName('w:strike').length > 0 || rPr.getElementsByTagName('w:dstrike').length > 0;

                        if (bold) runText = ` **${runText}** `;
                        if (italic) runText = ` _${runText}_ `;
                        if (underline) {
                            const uNode = uNodes[0] as any;
                            const uType = uNode.getAttribute('w:val');
                            if (uType && uType !== 'none' && uType !== 'single') {
                                runText = `<u type="${uType}">${runText}</u>`;
                            } else {
                                runText = `<u>${runText}</u>`;
                            }
                        }
                        if (strike) runText = `<s>${runText}</s>`;
                    }
                    text += runText;
                }

            } else if (nodeName === 'w:hyperlink') {
                const textNodes = child.getElementsByTagName('w:t');
                for (let j = 0; j < textNodes.length; j++) {
                    text += textNodes[j].textContent ?? '';
                }
            } else if (nodeName === 'm:oMath') {
                text += this.processMath(child, 'inline');
            } else if (nodeName === 'm:oMathPara') {
                const mathNodes = child.getElementsByTagName('m:oMath');
                for (let j = 0; j < mathNodes.length; j++) {
                    text += this.processMath(mathNodes[j], 'block');
                }
            }

            i++;
        }

        return text;
    }

    /**
     * 提取表格单元格文本
     * @param {Element} cell - 单元格节点
     * @returns {string} 单元格文本
     */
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
     * 解析表格
     * @param {Element} tableNode - 表格节点
     * @returns {string} Markdown 表格
     */
    parseTable(tableNode: Element) {
        const rows = tableNode.getElementsByTagName('w:tr');
        if (rows.length === 0) return '';

        let tableMarkdown = '';
        let columnCount = 0;

        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const cells = row.getElementsByTagName('w:tc');

            if (i === 0) {
                columnCount = cells.length;
            }

            let rowText = '|';
            for (let j = 0; j < cells.length; j++) {
                const cellText = this.extractCellText(cells[j]);
                rowText += ` ${cellText} |`;
            }
            tableMarkdown += rowText + '\n';

            // 添加表头分隔符
            if (i === 0) {
                tableMarkdown += '|' + ' --- |'.repeat(columnCount) + '\n';
            }
        }

        return tableMarkdown;
    }

    /**
     * 将 OOXML 转换为 Markdown
     * @param {string} xmlContent - document.xml 的内容
     * @returns {Promise<string>} Markdown 文本
     */
    async convertToMarkdown(xmlContent: string) {
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(xmlContent, 'text/xml');

            const body = doc.getElementsByTagName('w:body')[0];
            if (!body) {
                throw new Error('Document content not found');
            }

            let result = '';
            this.imageCounter = 1;
            this.bookmarkCounter = 1;
            this.listNumberingMap = new Map();

            const children = body.childNodes;
            for (let i = 0; i < children.length; i++) {
                const node = children[i] as any;
                if (node.nodeType !== 1) continue; // 跳过非元素节点

                const nodeName = node.nodeName.replace(/^w:/, '');

                // 处理表格
                if (nodeName === 'tbl') {
                    result += this.parseTable(node) + '\n\n';
                    continue;
                }

                // 处理块级公式段落
                if (nodeName === 'm:oMathPara') {
                    const mathNodes = node.getElementsByTagName('m:oMath');
                    for (let j = 0; j < mathNodes.length; j++) {
                        result += this.processMath(mathNodes[j], 'block');
                    }
                    continue;
                }

                // 处理段落
                if (nodeName === 'p') {
                    const styleNodes = node.getElementsByTagName('w:pStyle');
                    const style = styleNodes.length > 0 ? styleNodes[0].getAttribute('w:val') || '' : '';

                    const numPrNodes = node.getElementsByTagName('w:numPr');
                    const isNumbered = numPrNodes.length > 0;

                    // 获取列表编号信息
                    let listNumber: number | null = null;
                    if (isNumbered) {
                        const numIdNode = numPrNodes[0].getElementsByTagName('w:numId')[0];
                        const ilvlNode = numPrNodes[0].getElementsByTagName('w:ilvl')[0];
                        const numId = numIdNode ? numIdNode.getAttribute('w:val') : null;
                        const ilvl = ilvlNode ? parseInt(ilvlNode.getAttribute('w:val') || '0', 10) : 0;

                        // 只处理顶级列表项（ilvl === 0）
                        if (numId && ilvl === 0) {
                            // 获取或初始化该列表的当前编号
                            if (!this.listNumberingMap.has(numId)) {
                                this.listNumberingMap.set(numId, 1);
                            }
                            listNumber = this.listNumberingMap.get(numId)!;
                            // 递增该列表的编号
                            this.listNumberingMap.set(numId, listNumber + 1);
                        }
                    }

                    // 提取图片
                    const imageIds = this.extractImageIds(node);
                    for (const embedId of imageIds) {
                        const imgMarkdown = await this.processImage(embedId);
                        if (imgMarkdown) {
                            result += imgMarkdown + '\n\n';
                        }
                    }

                    // 提取文本（传入列表编号）
                    let text = this.extractParagraphText(node, listNumber);
                    text = text.trim();

                    if (!text && imageIds.length === 0) continue;
                    // 根据样式生成 Markdown
                    if (style == '1' || style == 'Heading1') {
                        result += `# ${text}\n\n`;
                    } else if (style == '2' || style == 'Heading2') {
                        result += `## ${text}\n\n`;
                    } else if (style == '3' || style == 'Heading3') {
                        result += `### ${text}\n\n`;
                    } else if (style == '4' || style == 'Heading4') {
                        result += `#### ${text}\n\n`;
                    } else if (style == '5' || style == 'Heading5') {
                        result += `##### ${text}\n\n`;
                    } else if (style == '6' || style == 'Heading6') {
                        result += `###### ${text}\n\n`;
                    } else if (isNumbered) {
                        result += `1. ${text}\n`;
                    } else if (text) {
                        result += `${text}\n\n`;
                    }
                }
            }

            return result.trim();
        } catch (error) {
            throw new Error(`Convert to markdown failed: ${error.message}`);
        }
    }

    /**
     * Reset converter state
     */
    reset() {
        this.images = {};
        this.relationshipMap = {};
        this.imageCounter = 1;
        this.bookmarkCounter = 1;
        this.listNumberingMap = new Map();
    }
}

// Export
export default OOXMLConverter;

// Helper function: Convert from Flat OPC XML string
export async function convertFlatOpcToMarkdown(xmlContent: string, options: OOXMLConverterOptions = {}) {
    if (!xmlContent || !xmlContent.includes('<pkg:package')) {
        return xmlContent;
    }
    const converter = new OOXMLConverter();
    return await converter.convertFromXml(xmlContent, options);
}

// ─── Flat OPC 构建（移植自前端 word-to-ooxml.ts）─────────────

function removeXmlDeclaration(xmlContent: string): string {
    if (!xmlContent) return xmlContent;
    return xmlContent
        .replace(/<\?xml\s+version\s*=\s*["'][\d.]+["']\s+encoding\s*=\s*["'][^"']+["']\s*\?>\s*/gi, '')
        .replace(/<\?xml\s+version\s*=\s*["'][\d.]+["']\s+standalone\s*=\s*["'][^"']+["']\s*\?>\s*/gi, '')
        .replace(/<\?xml\s+version\s*=\s*["'][\d.]+["']\s*\?>\s*/gi, '')
        .replace(/<\?xml[^?]*\?>\s*/gi, '')
        .trim();
}

const MEDIA_CONTENT_TYPES: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    emf: 'image/x-emf',
    wmf: 'image/x-wmf',
};

/**
 * 将 DOCX Buffer（zip）构建为 Flat OPC XML 字符串。
 * 等价于前端的 convertBase64ToOoxml，只是入参从 base64 字符串改为 Node Buffer。
 */
async function buildFlatOpcXml(zip: any): Promise<string> {
    let flatOpcXml = `<?xml version="1.0" standalone="yes"?>
<?mso-application progid="Word.Document"?>
<pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">`;

    const parts: Array<{ name: string; contentType: string; kind: 'xml' | 'binary' }> = [
        { name: '_rels/.rels', contentType: 'application/vnd.openxmlformats-package.relationships+xml', kind: 'xml' },
        { name: 'word/document.xml', contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml', kind: 'xml' },
        { name: 'word/styles.xml', contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml', kind: 'xml' },
        { name: 'word/fontTable.xml', contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml', kind: 'xml' },
        { name: 'word/settings.xml', contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml', kind: 'xml' },
        { name: 'word/webSettings.xml', contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.webSettings+xml', kind: 'xml' },
        { name: 'word/_rels/document.xml.rels', contentType: 'application/vnd.openxmlformats-package.relationships+xml', kind: 'xml' },
        { name: 'word/comments.xml', contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml', kind: 'xml' },
        { name: 'word/theme/theme1.xml', contentType: 'application/vnd.openxmlformats-officedocument.theme+xml', kind: 'xml' },
    ];

    for (const part of parts) {
        const content = await zip.file(part.name)?.async('text');
        if (!content) continue;
        flatOpcXml += `
    <pkg:part pkg:name="/${part.name}" pkg:contentType="${part.contentType}" pkg:padding="512">
        <pkg:xmlData>
            ${removeXmlDeclaration(content)}
        </pkg:xmlData>
    </pkg:part>`;
    }

    // 媒体文件（图片）
    const mediaFiles = Object.keys(zip.files).filter(
        (name: string) => name.startsWith('word/media/') && !zip.files[name].dir
    );
    for (const mediaFile of mediaFiles) {
        const mediaContent = await zip.file(mediaFile)?.async('base64');
        if (!mediaContent) continue;
        const extension = mediaFile.split('.').pop()?.toLowerCase() ?? '';
        const contentType = MEDIA_CONTENT_TYPES[extension] || 'application/octet-stream';
        flatOpcXml += `
    <pkg:part pkg:name="/${mediaFile}" pkg:contentType="${contentType}" pkg:compression="store">
        <pkg:binaryData>
            ${mediaContent}
        </pkg:binaryData>
    </pkg:part>`;
    }

    flatOpcXml += `
</pkg:package>`;
    return flatOpcXml;
}

/**
 * 服务器端入口：将 DOCX Buffer 转换为 Markdown。
 * 对齐前端 parseWord 的行为（含 OMML 公式 → LaTeX、图片 onProcessImage 回调）。
 */
export async function convertBufferToMarkdown(
    buffer: Buffer,
    options: OOXMLConverterOptions = {}
): Promise<string> {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(new Uint8Array(buffer));
    const flatOpcXml = await buildFlatOpcXml(zip);
    return await convertFlatOpcToMarkdown(flatOpcXml, options);
}
