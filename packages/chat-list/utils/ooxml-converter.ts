import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { parse } from 'ooxml-to-latex';

export interface CommentData {
    id: string;
    text: string;
    author?: string;
    date?: string;
}

export interface OOXMLConverterOptions {
    showParagraphNumber?: boolean;
    imageMode?: 'base64' | 'skip';
    onProcessImage?: (data: {
        base64: string,
        path: string,
        mimeType: string,
        imageName: string
    }) => Promise<string>;
}

/**
 * OOXML to Anchored Format Converter
 * 输出格式: [§N|样式] 内容
 * §N 为段落在 body 中的顺序索引（从 1 开始），用于精确定位 Word 段落
 *
 * 示例:
 *   [§1|H1] 第一章 标题
 *   [§2|H2] 1.1 小节
 *   [§3|P] 普通正文
 *   [§4|P] 普通文字 **加粗文字** _斜体文字_ 普通文字
 *   [§5|LB|1] 无序列表项第一项
 *   [§6|LB|2] 无序列表项第二项
 *   [§7|LN|1] 有序列表项第一项
 *   [§8|TB:3x2]
 *     [§8-R0|H] 列A | 列B | 列C
 *     [§8-R1] 数据1 | 数据2 | 数据3
 *   [§9|IMG] data:image/png;base64,...
 */
class OOXMLConverter {
    images: Record<string, string>;
    relationshipMap: Record<string, string>;
    commentsMap: Record<string, CommentData>;
    imageCounter: number;
    bookmarkCounter: number;
    imageOutputMode: 'base64' | 'skip';
    showParagraphNumber: boolean;
    styleMap: Record<string, string>;
    listCounter: number;
    lastListType: string | null;
    onProcessImage?: OOXMLConverterOptions['onProcessImage'];

    constructor() {
        this.images = {};
        this.relationshipMap = {};
        this.styleMap = {};
        this.commentsMap = {};
        this.imageCounter = 1;
        this.bookmarkCounter = 1;
        this.imageOutputMode = 'base64';
        this.showParagraphNumber = true;
        this.listCounter = 0;
        this.lastListType = null;
    }

    setImageMode(mode: 'base64' | 'skip') {
        this.imageOutputMode = mode;
    }

    setShowParagraphNumber(show: boolean) {
        this.showParagraphNumber = show;
    }

    // ─────────────────────────────────────────────────────────────
    // 关系映射解析
    // ─────────────────────────────────────────────────────────────
    parseRelationships(relsXml: string): Record<string, string> {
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

                if (type && type.includes('image') && id && target) {
                    // target 形如 "media/image1.png"，直接存储，与 this.images 的 key 保持一致
                    map[id] = target;
                }
            }

            return map;
        } catch (error) {
            console.error('Parse relationships failed:', error);
            return {};
        }
    }

    // ─────────────────────────────────────────────────────────────
    // 批注提取解析
    // ─────────────────────────────────────────────────────────────
    parseComments(commentsXml: string): Record<string, CommentData> {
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

    // ─────────────────────────────────────────────────────────────
    // 样式定义解析
    // ─────────────────────────────────────────────────────────────
    parseStyles(stylesXml: string): Record<string, string> {
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(stylesXml, 'text/xml');
            const styles = doc.getElementsByTagName('w:style');
            const map: Record<string, string> = {};

            for (let i = 0; i < styles.length; i++) {
                const style = styles[i];
                const styleId = style.getAttribute('w:styleId');
                const nameNode = style.getElementsByTagName('w:name')[0];
                const name = nameNode ? nameNode.getAttribute('w:val') : null;

                if (styleId && name) {
                    map[styleId] = name;
                }
            }

            return map;
        } catch (error) {
            console.error('Parse styles failed:', error);
            return {};
        }
    }

    // ─────────────────────────────────────────────────────────────
    // Flat OPC 解析
    // ─────────────────────────────────────────────────────────────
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
            let stylesXml = '';
            let commentsXml = '';
            this.images = {};

            for (let i = 0; i < parts.length; i++) {
                const part = parts[i];
                const name = part.getAttributeNS(pkgNs, 'name');

                if (name === '/word/document.xml') {
                    const xmlData = part.getElementsByTagNameNS(pkgNs, 'xmlData')[0];
                    if (xmlData) {
                        for (let j = 0; j < xmlData.childNodes.length; j++) {
                            if (xmlData.childNodes[j].nodeType === 1) {
                                documentXml = new XMLSerializer().serializeToString(xmlData.childNodes[j]);
                                break;
                            }
                        }
                    }
                } else if (name === '/word/comments.xml') {
                    const xmlData = part.getElementsByTagNameNS(pkgNs, 'xmlData')[0];
                    if (xmlData) {
                        for (let j = 0; j < xmlData.childNodes.length; j++) {
                            if (xmlData.childNodes[j].nodeType === 1) {
                                commentsXml = new XMLSerializer().serializeToString(xmlData.childNodes[j]);
                                break;
                            }
                        }
                    }
                } else if (name === '/word/_rels/document.xml.rels') {
                    const xmlData = part.getElementsByTagNameNS(pkgNs, 'xmlData')[0];
                    if (xmlData) {
                        for (let j = 0; j < xmlData.childNodes.length; j++) {
                            if (xmlData.childNodes[j].nodeType === 1) {
                                relsXml = new XMLSerializer().serializeToString(xmlData.childNodes[j]);
                                break;
                            }
                        }
                    }
                } else if (name === '/word/styles.xml') {
                    const xmlData = part.getElementsByTagNameNS(pkgNs, 'xmlData')[0];
                    if (xmlData) {
                        for (let j = 0; j < xmlData.childNodes.length; j++) {
                            if (xmlData.childNodes[j].nodeType === 1) {
                                stylesXml = new XMLSerializer().serializeToString(xmlData.childNodes[j]);
                                break;
                            }
                        }
                    }
                } else if (name && name.startsWith('/word/media/')) {
                    const binaryData = part.getElementsByTagNameNS(pkgNs, 'binaryData')[0];
                    if (binaryData?.textContent) {
                        // key 形如 "media/image1.png"，与关系映射的 target 保持一致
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

            if (stylesXml) {
                this.styleMap = this.parseStyles(stylesXml);
            }

            if (commentsXml) {
                this.commentsMap = this.parseComments(commentsXml);
            }

            return documentXml;
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            throw new Error(`Flat OPC parse failed: ${msg}`);
        }
    }

    // ─────────────────────────────────────────────────────────────
    // 对外入口
    // ─────────────────────────────────────────────────────────────
    async convertFromXml(
        ooxml: string,
        options: OOXMLConverterOptions = {}
    ): Promise<string> {
        this.reset();

        if (options.imageMode) this.setImageMode(options.imageMode);
        if (options.showParagraphNumber !== undefined) {
            this.setShowParagraphNumber(options.showParagraphNumber);
        }
        if (options.onProcessImage) {
            this.onProcessImage = options.onProcessImage;
        }

        const documentXml = await this.parseFlatOpc(ooxml);
        return await this.convertToAnchored(documentXml);
    }

    // ─────────────────────────────────────────────────────────────
    // 图片处理（修复路径映射 bug）
    // ─────────────────────────────────────────────────────────────
    async processImage(embedId: string): Promise<string> {
        if (this.imageOutputMode === 'skip') return '';

        // FIX: 直接使用 relationshipMap 中的 target（形如 "media/image1.png"）
        //      作为 this.images 的 key，不再错误地去掉 "media/" 前缀
        const imagePath = this.relationshipMap[embedId];
        if (!imagePath) {
            return '';
        }

        const imageBase64 = this.images[imagePath];
        if (!imageBase64) {
            return '';
        }

        const imageName = `image${this.imageCounter}`;
        this.imageCounter++;

        const match = imagePath.match(/\.(\w+)$/);
        const ext = match ? match[0].toLowerCase() : '.png';

        const mimeTypes: Record<string, string> = {
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.gif': 'image/gif',
            '.bmp': 'image/bmp',
            '.webp': 'image/webp',
        };
        const mimeType = mimeTypes[ext] ?? 'image/png';

        if (this.onProcessImage) {
            try {
                const url = await this.onProcessImage({
                    base64: `data:${mimeType};base64,${imageBase64}`,
                    path: imagePath,
                    mimeType,
                    imageName
                });
                return url;
            } catch (error) {
                console.error('Custom image processing failed:', error);
                // 失败后回退到默认逻辑
            }
        }

        if (this.imageOutputMode === 'base64') {
            return `data:${mimeType};base64,${imageBase64}`;
        }

        return '';
    }

    extractImageIds(node: Element): string[] {
        const blips = node.getElementsByTagName('a:blip');
        const imageIds: string[] = [];

        for (let i = 0; i < blips.length; i++) {
            const embedId =
                blips[i].getAttribute('r:embed') ?? blips[i].getAttribute('embed');
            if (embedId) imageIds.push(embedId);
        }

        return imageIds;
    }

    // ─────────────────────────────────────────────────────────────
    // 公式处理
    // ─────────────────────────────────────────────────────────────
    convertOMMLToLatex(mathNode: Element): string {
        try {
            return parse(mathNode.toString()) ?? '';
        } catch {
            return '';
        }
    }

    processMath(node: Element, type: 'inline' | 'block' = 'inline'): string {
        const latex = this.convertOMMLToLatex(node);
        if (!latex) return '';
        return type === 'block' ? `\\[\n${latex}\n\\]` : `\\(${latex}\\)`;
    }

    // ─────────────────────────────────────────────────────────────
    // 字段解析（交叉引用 REF/PAGEREF）
    // ─────────────────────────────────────────────────────────────
    /**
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
            const run = children[j] as Element;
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

        // 输出占位符，格式: {XREF:书签名:"缓存值"}
        // PAGEREF 加上类型标注，方便还原时区分
        const placeholder = refType === 'PAGEREF'
            ? `{PAGEREF:${bookmarkName}:"${display}"}`
            : `{XREF:${bookmarkName}:"${display}"}`;

        return { placeholder, nextIndex: j };
    }

    // ─────────────────────────────────────────────────────────────
    // 段落文本提取（run 级别保留行内格式标记）
    // FIX: 不再在段落级别笼统标注 B/I/U，改为对每个 run 单独包裹标记
    // FIX: 识别并保留交叉引用字段占位符
    // FIX: 提取书签信息（w:bookmarkStart）
    // @param listItemNumber - 当前列表项编号（如果是列表项），用于书签编号
    // ─────────────────────────────────────────────────────────────
    extractParagraphText(node: Element, listItemNumber: number | null = null): string {
        let text = '';
        const children = node.childNodes;
        let i = 0;

        // 如果是列表项，使用该列表项的编号作为书签编号
        let bookmarkNumToUse: number | null = listItemNumber;

        while (i < children.length) {
            const child = children[i] as Element;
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

                if (runText.trim()) {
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
                            const uNode = uNodes[0] as Element;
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
                    text += this.processMath(mathNodes[j] as Element, 'block');
                }
            } else if (nodeName === 'w:ins') {
                text += this.extractParagraphText(child);
            } else if (nodeName === 'w:del') {
                // 忽略删除内容
            }

            i++;
        }

        return text;
    }

    // ─────────────────────────────────────────────────────────────
    // 单元格文本提取
    // ─────────────────────────────────────────────────────────────
    extractCellText(cell: Element): string {
        const paragraphs = cell.getElementsByTagName('w:p');
        const parts: string[] = [];

        for (let i = 0; i < paragraphs.length; i++) {
            const t = this.extractParagraphText(paragraphs[i] as Element).trim();
            if (t) parts.push(t);
        }

        return parts.join(' ') || ' ';
    }

    // ─────────────────────────────────────────────────────────────
    // 表格解析（修复：只取直接子 w:tr，避免嵌套表格行混入）
    // ─────────────────────────────────────────────────────────────
    parseTable(tableNode: Element, paragraphIndex: number): string {
        // FIX: 只取直接子节点中的 w:tr，防止嵌套表格行混入导致行数错乱
        const directRows = Array.from(tableNode.childNodes).filter(
            (n) => n.nodeName === 'w:tr'
        ) as Element[];

        if (directRows.length === 0) return '';

        const columnCount = Array.from(directRows[0].childNodes).filter(
            (n) => n.nodeName === 'w:tc'
        ).length;

        const prefix = this.showParagraphNumber ? `§${paragraphIndex}|` : '';
        let result = `[${prefix}TB:${directRows.length}x${columnCount}]\n`;

        for (let i = 0; i < directRows.length; i++) {
            const row = directRows[i];
            // 同样只取直接子 w:tc
            const cells = Array.from(row.childNodes).filter(
                (n) => n.nodeName === 'w:tc'
            ) as Element[];

            const cellTexts = cells.map((c) => this.extractCellText(c));
            const rowPrefix = this.showParagraphNumber ? `§${paragraphIndex}-R${i}` : `R${i}`;
            const isHeader = i === 0;
            const rowTag = isHeader
                ? rowPrefix ? `[${rowPrefix}|H]` : `[H]`
                : rowPrefix ? `[${rowPrefix}]` : `[]`;

            result += `  ${rowTag} ${cellTexts.join(' | ')}\n`;
        }

        return result;
    }

    // ─────────────────────────────────────────────────────────────
    // 样式映射（修复：正则匹配，覆盖含空格/大小写/中文等变体）
    // ─────────────────────────────────────────────────────────────
    resolveStyleTag(style: string, numFmt: string | null): string {
        // ── 特殊标题匹配 ──────────────────────────────────────────
        if (/^title$/i.test(style) || /^标题$/.test(style)) return 'Title';
        if (/^subtitle$/i.test(style) || /^副标题$/.test(style)) return 'Subtitle';

        // ── 标题优先匹配（必须在 numFmt 检查之前！）──────────────────
        // 匹配 "heading1" / "heading 1" / "Heading1"（Word 英文样式）
        const headingMatch = style.match(/^heading\s*([1-9])$/i);
        if (headingMatch) return `H${headingMatch[1]}`;

        // 匹配 "1"~"9"（Word 常用数字别名，如 style="1" 表示 Heading 1）
        const numericHeading = style.match(/^([1-9])$/);
        if (numericHeading) return `H${numericHeading[1]}`;

        // 匹配中文样式名 "标题1"~"标题9"
        const chineseHeadingMatch = style.match(/^标题\s*([1-9])$/);
        if (chineseHeadingMatch) return `H${chineseHeadingMatch[1]}`;

        // ── 列表判断（仅在确认不是标题后才走到这里）────────────────────
        if (numFmt !== null) {
            if (numFmt === 'bullet' || numFmt === 'none' || numFmt === '') return 'LB';
            return 'LN';
        }

        if (/bullet|list/i.test(style)) return 'LB';

        return 'P';
    }

    /**
     * 从段落节点提取列表的 numFmt（有序/无序）
     * 返回 null 表示该段落不是列表项
     */
    extractNumFmt(paragraphNode: Element, doc: Document): string | null {
        const numPrNodes = paragraphNode.getElementsByTagName('w:numPr');
        if (numPrNodes.length === 0) return null;

        const styleNodes = paragraphNode.getElementsByTagName('w:pStyle');
        if (styleNodes.length > 0) {
            const style = styleNodes[0].getAttribute('w:val') ?? '';
            if (/^heading\s*[1-9]$/i.test(style) ||
                /^标题\s*[1-9]$/.test(style) ||
                /^[1-9]$/.test(style) ||
                /^title$/i.test(style) ||
                /^subtitle$/i.test(style) ||
                /^标题$/.test(style) ||
                /^副标题$/.test(style)) {
                return null;
            }
        }

        const outlineLvlNodes = paragraphNode.getElementsByTagName('w:outlineLvl');
        if (outlineLvlNodes.length > 0) {
            const val = outlineLvlNodes[0].getAttribute('w:val');
            if (val !== null) {
                const level = parseInt(val, 10);
                if (!isNaN(level) && level >= 0 && level <= 8) {
                    return null;
                }
            }
        }

        const numIdNode = paragraphNode.getElementsByTagName('w:numId')[0];
        const ilvlNode = paragraphNode.getElementsByTagName('w:ilvl')[0];

        if (!numIdNode) return null;

        const numId = numIdNode.getAttribute('w:val');
        const ilvl = ilvlNode?.getAttribute('w:val') ?? '0';

        // 尝试从 numbering.xml 中读取 numFmt（Flat OPC 中通常已展开）
        // 若找不到则降级：有 numPr 但无法确定格式，默认返回空字符串（→ LB）
        const numFmtNodes = doc.getElementsByTagName('w:numFmt');
        for (let i = 0; i < numFmtNodes.length; i++) {
            const nf = numFmtNodes[i];
            // 找到对应 numId + ilvl 的定义
            const lvlOverride = nf.parentNode as Element | null;
            if (!lvlOverride) continue;

            const lvlVal = lvlOverride.getAttribute('w:ilvl');
            const abstractNumNode = lvlOverride.parentNode as Element | null;
            if (!abstractNumNode) continue;

            const numIdAttr = abstractNumNode.getAttribute('w:numId');
            if (numIdAttr === numId && lvlVal === ilvl) {
                return nf.getAttribute('w:val') ?? '';
            }
        }

        // 降级：有 numPr 但找不到格式定义时返回空字符串
        return '';
    }

    // ─────────────────────────────────────────────────────────────
    // 主转换逻辑
    // ─────────────────────────────────────────────────────────────
    async convertToAnchored(xmlContent: string): Promise<string> {
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(xmlContent, 'text/xml');

            const body = doc.getElementsByTagName('w:body')[0];
            if (!body) throw new Error('Document body not found');

            let result = '';
            this.imageCounter = 1;
            this.listCounter = 0;
            this.lastListType = null;
            let paragraphIndex = 0;

            const children = body.childNodes;

            for (let i = 0; i < children.length; i++) {
                const node = children[i] as Element;
                if (node.nodeType !== 1) continue;

                const nodeName = node.nodeName;

                // 白名单：只计 w:p 和 w:tbl，其余（w:sectPr、w:sdt、w:commentRangeEnd 等）全部跳过
                // executor 的 parseBodyBlocks 采用相同策略，保证 §N 编号严格对齐
                if (nodeName !== 'w:p' && nodeName !== 'w:tbl') continue;

                paragraphIndex++;
                const prefix = this.showParagraphNumber ? `§${paragraphIndex}|` : '';

                // ── 表格 ──────────────────────────────────────────
                if (nodeName === 'w:tbl') {
                    // 表格打断列表序号
                    this.listCounter = 0;
                    this.lastListType = null;
                    result += this.parseTable(node, paragraphIndex) + '\n';
                    continue;
                }



                // ── 段落 ──────────────────────────────────────────
                if (nodeName === 'w:p') {
                    // 处理图片段落
                    const imageIds = this.extractImageIds(node);
                    if (imageIds.length > 0) {
                        // 图片打断列表序号
                        this.listCounter = 0;
                        this.lastListType = null;
                        for (const embedId of imageIds) {
                            const imgData = await this.processImage(embedId);
                            if (imgData) {
                                result += `[${prefix}IMG] ${imgData}\n\n`;
                            } else {
                                result += `[${prefix}IMG:placeholder]\n\n`;
                            }
                        }
                        continue;
                    }

                    // 样式名
                    const styleNodes = node.getElementsByTagName('w:pStyle');

                    let style =
                        styleNodes.length > 0
                            ? styleNodes[0].getAttribute('w:val') ?? ''
                            : '';

                    // 如果 style 是 ID，尝试从 styleMap 解析出展示名
                    if (this.styleMap[style]) {
                        style = this.styleMap[style];
                    }

                    // 如果没有明确匹配到 Heading，尝试读取 outlineLvl
                    if (!/^heading\s*[1-9]$/i.test(style) && !/^标题\s*[1-9]$/.test(style) && !/^[1-9]$/.test(style)) {
                        const outlineLvlNodes = node.getElementsByTagName('w:outlineLvl');
                        if (outlineLvlNodes.length > 0) {
                            const val = outlineLvlNodes[0].getAttribute('w:val');
                            if (val !== null) {
                                const level = parseInt(val, 10);
                                if (!isNaN(level) && level >= 0 && level <= 8) {
                                    style = `Heading ${level + 1}`;
                                }
                            }
                        }
                    }

                    // FIX: 提取 numFmt 以准确区分有序/无序列表
                    const numFmt = this.extractNumFmt(node, doc as unknown as Document);

                    const styleTag = this.resolveStyleTag(style, numFmt);

                    // ── 列表序号逻辑 ──────────────────────────────
                    // 先计算列表编号，再提取文本（以便将编号传递给书签）
                    let listNumber: number | null = null;
                    let finalTag: string;
                    if (styleTag === 'LB' || styleTag === 'LN') {
                        // 同类型列表连续时累加，切换类型或从非列表进入时重置
                        if (this.lastListType === styleTag) {
                            this.listCounter++;
                        } else {
                            this.listCounter = 1;
                            this.lastListType = styleTag;
                        }
                        listNumber = this.listCounter;
                        finalTag = `${styleTag}|${this.listCounter}`;
                    } else {
                        // 非列表段落，重置列表状态
                        this.listCounter = 0;
                        this.lastListType = null;
                        finalTag = styleTag;
                    }

                    // 提取文本（传入列表编号，用于书签信息）
                    const text = this.extractParagraphText(node, listNumber).trim();
                    if (!text) continue;

                    result += `[${prefix}${finalTag}] ${text}\n\n`;
                }
            }

            return result.trim();
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            throw new Error(`Convert to anchored format failed: ${msg}`);
        }
    }

    // ─────────────────────────────────────────────────────────────
    // 状态重置（convertFromXml 入口处自动调用）
    // ─────────────────────────────────────────────────────────────
    reset() {
        this.images = {};
        this.relationshipMap = {};
        this.styleMap = {};
        this.commentsMap = {};
        this.imageCounter = 1;
        this.bookmarkCounter = 1;
        this.listCounter = 0;
        this.lastListType = null;
    }
}

export default OOXMLConverter;

export async function convertFlatOpcToAnchored(
    xmlContent: string,
    options: OOXMLConverterOptions = {}
): Promise<string> {
    if (!xmlContent || !xmlContent.includes('<pkg:package')) {
        return xmlContent;
    }

    const converter = new OOXMLConverter();
    return await converter.convertFromXml(xmlContent, options);
}