import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { parse } from 'omml-to-latex'
import {
    extractParaIdFromWpElement,
    formatParagraphAnchorPrefix,
} from 'chat-list/utils/paragraph-anchor-id';

export interface CommentData {
    id: string;
    text: string;
    author?: string;
    date?: string;
}

export interface NoteData {
    id: string;
    text: string;
}

export interface OOXMLConverterOptions {
    showParagraphNumber?: boolean;
    imageMode?: 'base64' | 'skip';
    includeTableParagraphs?: boolean;
    onProcessImage?: (data: {
        base64: string,
        path: string,
        mimeType: string,
        imageName: string
    }) => Promise<string>;
}

const ONOFF_FALSE = new Set(['0', 'false', 'off']);

/**
 * OOXML to Anchored Format Converter
 * 输出格式: [§N|样式] 段落内容，[TN:MxK] / [TN-R0|H] / [TN-R1] 表格
 * §N 为 paragraph 索引（从 1 开始）
 *   - 当 includeTableParagraphs=true（默认）：计数所有段落（含表格内段落）
 *   - 当 includeTableParagraphs=false：只计数表格外的段落，表格内段落不参与计数
 * TN 为 table 索引（从 1 开始，= table index + 1），-R0 为表头行，-R1 为数据行
 *
 * 示例（includeTableParagraphs=true）:
 *   [§1|H1] 第一章 标题
 *   [§2|H2] 1.1 小节
 *   [§3|P] 普通正文
 *   [§4|P] 普通文字 **加粗文字** _斜体文字_ 普通文字
 *   [T1:3x2]
 *     [T1-R0|H] 列A | 列B | 列C
 *     [T1-R1] 数据1 | 数据2 | 数据3
 *   [§5|P] 表格后的段落
 *
 * 示例（includeTableParagraphs=false）:
 *   [§1|H1] 第一章 标题
 *   [§2|H2] 1.1 小节
 *   [§3|P] 普通正文
 *   [T1:3x2]
 *     [T1-R0|H] 列A | 列B | 列C
 *     [T1-R1] 数据1 | 数据2 | 数据3
 *   [§4|P] 表格后的段落（段落编号不跳过表格内的段落）
 *
 * 合并单元格标记：
 *   [MERGE:H] 横向合并跳过（该位置被左侧单元格 gridSpan 占用，不可写入）
 *   [MERGE:V] 纵向合并跳过（该位置被上方单元格 vMerge 占用，不可写入）
 *
 * 其他标记：
 *   [§N|IMG] data:image/png;base64,...  图片段落
 *   [§N|CHART] type=column title="..." series="A|B" categories="1月|2月"  原生图表段落
 *   [§N|TOC-START]  目录开始
 *   [§N|TOC-END]    目录结束
 */
class OOXMLConverter {
    images: Record<string, string>;
    /** chart part XML keyed by target path, e.g. charts/chart1.xml */
    chartParts: Record<string, string>;
    relationshipMap: Record<string, string>;
    commentsMap: Record<string, CommentData>;
    footnoteMap: Record<string, NoteData>;
    endnoteMap: Record<string, NoteData>;
    imageCounter: number;
    chartCounter: number;
    bookmarkCounter: number;
    imageOutputMode: 'base64' | 'skip';
    showParagraphNumber: boolean;
    includeTableParagraphs: boolean;
    styleMap: Record<string, string>;
    listCounter: number;
    lastListType: string | null;
    onProcessImage?: OOXMLConverterOptions['onProcessImage'];
    numberingMap: Record<string, Record<string, string>>;  // { numId: { ilvl: numFmt } }

    constructor() {
        this.images = {};
        this.chartParts = {};
        this.relationshipMap = {};
        this.styleMap = {};
        this.commentsMap = {};
        this.footnoteMap = {};
        this.endnoteMap = {};
        this.imageCounter = 1;
        this.chartCounter = 1;
        this.bookmarkCounter = 1;
        this.imageOutputMode = 'base64';
        this.showParagraphNumber = true;
        this.includeTableParagraphs = true;
        this.listCounter = 0;
        this.lastListType = null;
        this.numberingMap = {};
    }

    setImageMode(mode: 'base64' | 'skip') {
        this.imageOutputMode = mode;
    }

    setShowParagraphNumber(show: boolean) {
        this.showParagraphNumber = show;
    }

    setIncludeTableParagraphs(include: boolean) {
        this.includeTableParagraphs = include;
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

                if (!id || !target || !type) continue;

                if (type.includes('image')) {
                    // target 形如 "media/image1.png"，直接存储，与 this.images 的 key 保持一致
                    map[id] = target;
                } else if (type.includes('/relationships/chart')) {
                    // charts/chart1.xml
                    map[id] = target.replace(/^\//, '');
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
    // 脚注 / 尾注提取解析（footnotes.xml / endnotes.xml）
    // Word 会自动插入 id="0"（分隔线）和 id="-1"（续表分隔线），跳过这两个
    // ─────────────────────────────────────────────────────────────
    parseNotes(notesXml: string, tagName: 'w:footnote' | 'w:endnote'): Record<string, NoteData> {
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(notesXml, 'text/xml');
            const notes = doc.getElementsByTagName(tagName);
            const map: Record<string, NoteData> = {};

            for (let i = 0; i < notes.length; i++) {
                const note = notes[i];
                const id = note.getAttribute('w:id');
                // 跳过 Word 自动插入的分隔线条目
                if (!id || id === '0' || id === '-1') continue;

                let text = '';
                const tNodes = note.getElementsByTagName('w:t');
                for (let j = 0; j < tNodes.length; j++) {
                    text += tNodes[j].textContent || '';
                }

                map[id] = { id, text };
            }

            return map;
        } catch (error) {
            console.error(`Parse ${tagName} failed:`, error);
            return {};
        }
    }


    /**
     * 解析 numbering.xml（编号定义）
     * numberingMap 结构: { numId: { ilvl: numFmt } }
     * 例如: { "1": { "0": "decimal", "1": "lowerLetter" }, "2": { "0": "bullet" } }
     */
    parseNumbering(numberingXml: string): Record<string, Record<string, string>> {
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(numberingXml, 'text/xml');
            const map: Record<string, Record<string, string>> = {};

            // 解析抽象编号定义（w:abstractNum）
            const abstractNumMap: Record<string, Record<string, string>> = {};
            const abstractNums = doc.getElementsByTagName('w:abstractNum');
            for (let i = 0; i < abstractNums.length; i++) {
                const an = abstractNums[i];
                const abstractNumId = an.getAttribute('w:abstractNumId');
                if (!abstractNumId) continue;
                const lvls: Record<string, string> = {};
                const lvlNodes = an.getElementsByTagName('w:lvl');
                for (let j = 0; j < lvlNodes.length; j++) {
                    const lvl = lvlNodes[j];
                    const ilvl = lvl.getAttribute('w:ilvl');
                    const numFmtNode = lvl.getElementsByTagName('w:numFmt')[0];
                    if (ilvl !== null && numFmtNode) {
                        lvls[ilvl] = numFmtNode.getAttribute('w:val') ?? 'decimal';
                    }
                }
                abstractNumMap[abstractNumId] = lvls;
            }

            // 解析编号实例（w:num），链接到抽象编号
            const nums = doc.getElementsByTagName('w:num');
            for (let i = 0; i < nums.length; i++) {
                const num = nums[i];
                const numId = num.getAttribute('w:numId');
                if (!numId) continue;

                const abstractNumIdNode = num.getElementsByTagName('w:abstractNumId')[0];
                if (!abstractNumIdNode) continue;
                const abstractNumId = abstractNumIdNode.getAttribute('w:val');
                if (!abstractNumId || !abstractNumMap[abstractNumId]) continue;

                // 合并：以抽象编号定义为基准，再用实例中的覆盖（如果有 lvlOverride）
                const lvls: Record<string, string> = { ...abstractNumMap[abstractNumId] };

                const lvlOverrideNodes = num.getElementsByTagName('w:lvlOverride');
                for (let j = 0; j < lvlOverrideNodes.length; j++) {
                    const lo = lvlOverrideNodes[j];
                    const ilvl = lo.getAttribute('w:ilvl');
                    if (ilvl === null) continue;
                    const lvlNode = lo.getElementsByTagName('w:lvl')[0];
                    if (lvlNode) {
                        const numFmtNode = lvlNode.getElementsByTagName('w:numFmt')[0];
                        if (numFmtNode) {
                            lvls[ilvl] = numFmtNode.getAttribute('w:val') ?? lvls[ilvl] ?? 'decimal';
                        }
                    }
                }

                map[numId] = lvls;
            }

            return map;
        } catch (error) {
            console.error('Parse numbering failed:', error);
            return {};
        }
    }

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
            let footnotesXml = '';
            let endnotesXml = '';
            this.images = {};
            this.chartParts = {};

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
                } else if (name === '/word/footnotes.xml') {
                    const xmlData = part.getElementsByTagNameNS(pkgNs, 'xmlData')[0];
                    if (xmlData) {
                        for (let j = 0; j < xmlData.childNodes.length; j++) {
                            if (xmlData.childNodes[j].nodeType === 1) {
                                footnotesXml = new XMLSerializer().serializeToString(xmlData.childNodes[j]);
                                break;
                            }
                        }
                    }
                } else if (name === '/word/endnotes.xml') {
                    const xmlData = part.getElementsByTagNameNS(pkgNs, 'xmlData')[0];
                    if (xmlData) {
                        for (let j = 0; j < xmlData.childNodes.length; j++) {
                            if (xmlData.childNodes[j].nodeType === 1) {
                                endnotesXml = new XMLSerializer().serializeToString(xmlData.childNodes[j]);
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
                } else if (name === '/word/numbering.xml') {
                    const xmlData = part.getElementsByTagNameNS(pkgNs, 'xmlData')[0];
                    if (xmlData) {
                        let numberingXml = '';
                        for (let j = 0; j < xmlData.childNodes.length; j++) {
                            if (xmlData.childNodes[j].nodeType === 1) {
                                numberingXml = new XMLSerializer().serializeToString(xmlData.childNodes[j]);
                                break;
                            }
                        }
                        if (numberingXml) {
                            this.numberingMap = this.parseNumbering(numberingXml);
                        }
                    }
                } else if (name && name.startsWith('/word/media/')) {
                    const binaryData = part.getElementsByTagNameNS(pkgNs, 'binaryData')[0];
                    if (binaryData?.textContent) {
                        // key 形如 "media/image1.png"，与关系映射的 target 保持一致
                        const relativePath = name.replace('/word/', '');
                        this.images[relativePath] = binaryData.textContent.replace(/\s+/g, '');
                    }
                } else if (
                    name
                    && name.startsWith('/word/charts/')
                    && name.endsWith('.xml')
                    && !name.includes('/_rels/')
                ) {
                    const xmlData = part.getElementsByTagNameNS(pkgNs, 'xmlData')[0];
                    if (xmlData) {
                        for (let j = 0; j < xmlData.childNodes.length; j++) {
                            if (xmlData.childNodes[j].nodeType === 1) {
                                const relativePath = name.replace('/word/', '');
                                this.chartParts[relativePath] = new XMLSerializer().serializeToString(
                                    xmlData.childNodes[j] as Element,
                                );
                                break;
                            }
                        }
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

            if (footnotesXml) {
                this.footnoteMap = this.parseNotes(footnotesXml, 'w:footnote');
            }

            if (endnotesXml) {
                this.endnoteMap = this.parseNotes(endnotesXml, 'w:endnote');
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
        if (options.includeTableParagraphs !== undefined) {
            this.setIncludeTableParagraphs(options.includeTableParagraphs);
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
        // FIX: 直接使用 relationshipMap 中的 target（形如 "media/image1.png"）
        //      作为 this.images 的 key，不再错误地去掉 "media/" 前缀
        const imagePath = this.relationshipMap[embedId];
        if (!imagePath) {
            // 路径映射失败时，仍输出占位符让模型知道这里有图片
            if (this.imageOutputMode === 'skip') {
                const imageName = `image${this.imageCounter}`;
                this.imageCounter++;
                return `![${imageName}](placeholder)`;
            }
            return '';
        }

        const imageBase64 = this.images[imagePath];
        if (!imageBase64) {
            if (this.imageOutputMode === 'skip') {
                const imageName = `image${this.imageCounter}`;
                this.imageCounter++;
                return `![${imageName}](placeholder)`;
            }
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

        // 自定义图片处理回调优先：
        // 即使 imageOutputMode === 'skip'（不内联 base64），也允许通过
        // onProcessImage 把图片落盘（如保存到项目文件夹）并返回文件路径。
        // 回调失败时回退到默认逻辑。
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

        if (this.imageOutputMode === 'skip') {
            return `![${imageName}](placeholder)`;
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

    /** c:chart @r:id in a chart drawing (not picture blip). */
    extractChartRelId(node: Element): string | null {
        const chartNodes = node.getElementsByTagName('c:chart');
        for (let i = 0; i < chartNodes.length; i++) {
            const relId =
                chartNodes[i].getAttribute('r:id')
                ?? chartNodes[i].getAttributeNS(
                    'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
                    'id',
                );
            if (relId) return relId;
        }

        const graphicDataList = node.getElementsByTagName('a:graphicData');
        for (let i = 0; i < graphicDataList.length; i++) {
            const uri = graphicDataList[i].getAttribute('uri') ?? '';
            if (!uri.includes('/chart')) continue;
            const inner = graphicDataList[i].getElementsByTagName('c:chart');
            if (inner.length > 0) {
                const relId =
                    inner[0].getAttribute('r:id')
                    ?? inner[0].getAttributeNS(
                        'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
                        'id',
                    );
                if (relId) return relId;
            }
        }
        return null;
    }

    private readChartStrCache(parent: Element): string[] {
        const C_NS = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
        const cache = parent.getElementsByTagNameNS(C_NS, 'strCache')[0];
        if (!cache) return [];
        const pts = cache.getElementsByTagNameNS(C_NS, 'pt');
        const row: { idx: number; v: string }[] = [];
        for (let p = 0; p < pts.length; p++) {
            const idx = parseInt(pts[p].getAttribute('idx') ?? String(p), 10);
            const vNode = pts[p].getElementsByTagNameNS(C_NS, 'v')[0];
            row.push({ idx, v: vNode?.textContent ?? '' });
        }
        row.sort((a, b) => a.idx - b.idx);
        return row.map((r) => r.v);
    }

    private detectChartType(chartRoot: Element): string {
        const C_NS = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
        const typeMap: [string, string][] = [
            ['barChart', 'column'],
            ['lineChart', 'line'],
            ['pieChart', 'pie'],
            ['scatterChart', 'scatter'],
            ['areaChart', 'area'],
            ['doughnutChart', 'doughnut'],
            ['radarChart', 'radar'],
            ['bubbleChart', 'bubble'],
            ['stockChart', 'stock'],
            ['surfaceChart', 'surface'],
        ];
        for (const [tag, label] of typeMap) {
            if (chartRoot.getElementsByTagNameNS(C_NS, tag).length > 0) {
                if (tag === 'barChart') {
                    const bar = chartRoot.getElementsByTagNameNS(C_NS, 'barChart')[0];
                    const dir = bar?.getElementsByTagNameNS(C_NS, 'barDir')[0]?.getAttribute('val');
                    return dir === 'bar' ? 'bar' : 'column';
                }
                return label;
            }
        }
        return 'chart';
    }

    private summarizeChartXml(chartXml: string): string {
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(chartXml, 'text/xml');
            const C_NS = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
            const A_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main';
            const root = doc.documentElement;
            if (!root) return 'type=chart';

            const chartType = this.detectChartType(root);

            let title = '';
            const titleNodes = doc.getElementsByTagNameNS(C_NS, 'title');
            if (titleNodes.length) {
                const t = titleNodes[0].getElementsByTagNameNS(A_NS, 't');
                if (t.length) title = (t[0].textContent ?? '').trim();
            }

            const seriesNames: string[] = [];
            const serNodes = doc.getElementsByTagNameNS(C_NS, 'ser');
            for (let i = 0; i < serNodes.length; i++) {
                const tx = serNodes[i].getElementsByTagNameNS(C_NS, 'tx')[0];
                if (!tx) continue;
                const cached = this.readChartStrCache(tx);
                if (cached.length) seriesNames.push(cached[0]);
            }

            let categories: string[] = [];
            if (serNodes.length > 0) {
                const cat = serNodes[0].getElementsByTagNameNS(C_NS, 'cat')[0];
                if (cat) categories = this.readChartStrCache(cat);
            }

            const parts: string[] = [`type=${chartType}`];
            if (title) parts.push(`title="${this.escapeChartMeta(title)}"`);
            if (seriesNames.length) {
                parts.push(`series="${this.escapeChartMeta(seriesNames.slice(0, 6).join('|'))}"`);
            }
            if (categories.length) {
                parts.push(`categories="${this.escapeChartMeta(categories.slice(0, 12).join('|'))}"`);
            }
            return parts.join(' ');
        } catch {
            return 'type=chart';
        }
    }

    private escapeChartMeta(text: string): string {
        return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    }

    describeChart(chartRelId: string): string {
        const chartName = `chart${this.chartCounter}`;
        this.chartCounter++;

        const target = this.relationshipMap[chartRelId];
        if (!target) {
            return `id=${chartName} type=chart (metadata unavailable)`;
        }

        const chartXml = this.chartParts[target];
        if (!chartXml) {
            return `id=${chartName} type=chart target=${target} (chart part not in OOXML package)`;
        }

        const summary = this.summarizeChartXml(chartXml);
        return `id=${chartName} ${summary}`;
    }

    // ─────────────────────────────────────────────────────────────
    // 公式处理
    // ─────────────────────────────────────────────────────────────
    convertOMMLToLatex(mathNode: Element): string {
        console.log(mathNode.toString());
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

        // 输出占位符，格式: {REF:书签名:"缓存值"}
        // PAGEREF 加上类型标注，方便还原时区分
        const placeholder = refType === 'PAGEREF'
            ? `{PAGEREF:${bookmarkName}:"${display}"}`
            : `{REF:${bookmarkName}:"${display}"}`;

        return { placeholder, nextIndex: j };
    }

    isOnOff(nodes: ArrayLike<Element>, tagName: string): boolean {
        return Array.from(nodes)
            .filter(n => n.nodeName === tagName)
            .some(n => {
                const val = n.getAttribute('w:val');
                return val === null || !ONOFF_FALSE.has(val);
            });
    }

    /** w:ins / w:del 上的 author、date 转为 HTML 属性片段 */
    revisionAttrs(revNode: Element): string {
        const author = revNode.getAttribute('w:author') || '';
        const date = revNode.getAttribute('w:date') || '';
        let attrs = '';
        if (author) attrs += ` author="${author.replace(/"/g, '&quot;')}"`;
        if (date) attrs += ` date="${date.replace(/"/g, '&quot;')}"`;
        return attrs;
    }

    /** 从 w:r 读取 w:t 与 w:delText（修订删除 run 使用 delText） */
    runPlainText(run: Element): string {
        let runText = '';
        const textNodes = run.getElementsByTagName('w:t');
        for (let j = 0; j < textNodes.length; j++) {
            runText += textNodes[j].textContent ?? '';
        }
        const delTextNodes = run.getElementsByTagName('w:delText');
        for (let j = 0; j < delTextNodes.length; j++) {
            runText += delTextNodes[j].textContent ?? '';
        }
        return runText;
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

                // ── 脚注引用 ─────────────────────────────────────
                const footnoteRef = child.getElementsByTagName('w:footnoteReference')[0];
                if (footnoteRef) {
                    const refId = footnoteRef.getAttribute('w:id');
                    if (refId && this.footnoteMap[refId]) {
                        const noteText = this.footnoteMap[refId].text;
                        text += `<footnote id="${refId}">${noteText}</footnote>`;
                    } else if (refId) {
                        text += `<footnote id="${refId}"/>`;
                    }
                    i++;
                    continue;
                }

                // ── 尾注引用 ─────────────────────────────────────
                const endnoteRef = child.getElementsByTagName('w:endnoteReference')[0];
                if (endnoteRef) {
                    const refId = endnoteRef.getAttribute('w:id');
                    if (refId && this.endnoteMap[refId]) {
                        const noteText = this.endnoteMap[refId].text;
                        text += `<endnote id="${refId}">${noteText}</endnote>`;
                    } else if (refId) {
                        text += `<endnote id="${refId}"/>`;
                    }
                    i++;
                    continue;
                }

                // ── 普通 run ────────────────────────────────────
                // 检测分页符/换行符
                const brNodes = child.getElementsByTagName('w:br');
                for (let k = 0; k < brNodes.length; k++) {
                    const brType = brNodes[k].getAttribute('w:type');
                    if (brType === 'page') {
                        text += '{PAGEBREAK}';
                    } else {
                        // 普通换行符
                        text += '\n';
                    }
                }

                const runText = this.runPlainText(child);

                if (runText.trim()) {
                    const rPr = child.getElementsByTagName('w:rPr')[0];
                    if (rPr) {
                        const bold = this.isOnOff(rPr.getElementsByTagName('w:b'), 'w:b')
                            || this.isOnOff(rPr.getElementsByTagName('w:bCs'), 'w:bCs');
                        const italic = this.isOnOff(rPr.getElementsByTagName('w:i'), 'w:i')
                            || this.isOnOff(rPr.getElementsByTagName('w:iCs'), 'w:iCs');
                        const strike = this.isOnOff(rPr.getElementsByTagName('w:strike'), 'w:strike')
                            || this.isOnOff(rPr.getElementsByTagName('w:dstrike'), 'w:dstrike');

                        const uNodes = rPr.getElementsByTagName('w:u');
                        const underline = uNodes.length > 0;

                        if (bold) runText = ` **${runText}** `;
                        if (italic) runText = ` _${runText}_ `;
                        if (underline) {
                            const uNode = uNodes[0] as Element;
                            const uType = uNode.getAttribute('w:val');
                            if (uType !== 'none') {
                                if (uType && uType !== 'single') {
                                    runText = `<u type="${uType}">${runText}</u>`;
                                } else {
                                    runText = `<u>${runText}</u>`;
                                }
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
                const inner = this.extractParagraphText(child, listItemNumber);
                if (inner) {
                    text += `<ins${this.revisionAttrs(child)}>${inner}</ins>`;
                }
            } else if (nodeName === 'w:del') {
                const inner = this.extractParagraphText(child, listItemNumber);
                if (inner) {
                    text += `<del${this.revisionAttrs(child)}>${inner}</del>`;
                }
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
    parseTable(tableNode: Element, paragraphIndex: number, tableIndex: number): string {
        const directRows = Array.from(tableNode.childNodes).filter(
            (n) => n.nodeName === 'w:tr'
        ) as Element[];

        if (directRows.length === 0) return '';

        // ── 用第一行实际展开确定列数 ──────────────────────────
        const firstRowCells = Array.from(directRows[0].childNodes)
            .filter(n => n.nodeName === 'w:tc') as Element[];
        let totalCols = 0;
        for (const cell of firstRowCells) {
            const gs = cell.getElementsByTagName('w:gridSpan')[0] as Element | undefined;
            const span = gs ? Math.max(1, parseInt(gs.getAttribute('w:val') ?? '1', 10) || 1) : 1;
            totalCols += span;
        }

        if (totalCols === 0) return '';

        //console.log(`[parseTable] T${tableIndex + 1}: ${directRows.length} rows x ${totalCols} cols`);

        const grid: string[][] = Array.from({ length: directRows.length }, () =>
            new Array(totalCols).fill('')
        );
        const vMergeActive: boolean[] = new Array(totalCols).fill(false);
        const vMergeColSpan: number[] = new Array(totalCols).fill(1);

        for (let r = 0; r < directRows.length; r++) {
            const row = directRows[r];
            const cells = Array.from(row.childNodes).filter(n => n.nodeName === 'w:tc') as Element[];

            // ── 预扫描：确定本行哪些逻辑列有真实的 vMerge 延续格 ──
            const rowVMergeContinueCols: Set<number> = new Set();
            {
                let scanCol = 0;
                let scanPhysIdx = 0;
                while (scanCol < totalCols && scanPhysIdx < cells.length) {
                    if (vMergeActive[scanCol]) {
                        // 这列被标记为 active，看物理格是否是延续格
                        const cell = cells[scanPhysIdx];
                        const tcPr = cell.getElementsByTagName('w:tcPr')[0] as Element | undefined;
                        const vMergeNode = tcPr?.getElementsByTagName('w:vMerge')[0] as Element | undefined;
                        const vMergeVal = vMergeNode?.getAttribute('w:val');
                        const isContinue = vMergeNode !== undefined && vMergeVal !== 'restart';

                        if (isContinue) {
                            // 真实延续格，记录它覆盖的所有逻辑列
                            const inheritSpan = vMergeColSpan[scanCol];
                            for (let dc = 0; dc < inheritSpan; dc++) {
                                if (scanCol + dc < totalCols) rowVMergeContinueCols.add(scanCol + dc);
                            }
                            scanPhysIdx++;
                            scanCol += inheritSpan;
                        } else {
                            // 物理格不是延续格，说明这列的 vMerge 在本行结束
                            scanCol++;
                        }
                    } else {
                        // 非 active 列，消费一个物理格
                        const cell = cells[scanPhysIdx];
                        const tcPr = cell.getElementsByTagName('w:tcPr')[0] as Element | undefined;
                        const gs = tcPr?.getElementsByTagName('w:gridSpan')[0] as Element | undefined;
                        const colSpan = gs ? Math.max(1, parseInt(gs.getAttribute('w:val') ?? '1', 10) || 1) : 1;
                        const effectiveSpan = Math.min(colSpan, totalCols - scanCol);
                        scanPhysIdx++;
                        scanCol += effectiveSpan;
                    }
                }
            }

            //console.log(`[parseTable] r=${r} rowVMergeContinueCols: [${Array.from(rowVMergeContinueCols).join(', ')}]`);

            // ── 主循环 ────────────────────────────────────────
            const newVMergeActive: boolean[] = new Array(totalCols).fill(false);
            let col = 0;
            let physIdx = 0;

            while (col < totalCols) {
                if (vMergeActive[col] && rowVMergeContinueCols.has(col)) {
                    // 本行有真实延续格，填 MERGE:V
                    const inheritSpan = vMergeColSpan[col];
                    //console.log(`[parseTable] r=${r} col=${col} → MERGE:V (inheritSpan=${inheritSpan})`);
                    for (let dc = 0; dc < inheritSpan; dc++) {
                        if (col + dc < totalCols) {
                            grid[r][col + dc] = '[MERGE:V]';
                            newVMergeActive[col + dc] = true;
                        }
                    }
                    // 消费对应的物理格
                    physIdx++;
                    col += inheritSpan;

                } else if (vMergeActive[col] && !rowVMergeContinueCols.has(col)) {
                    // vMerge 在本行结束，不填 MERGE:V，不消费物理格，让下面正常处理
                    //console.log(`[parseTable] r=${r} col=${col} → vMerge ends`);
                    vMergeActive[col] = false;
                    // 不推进 col，继续走到 else 分支

                } else {
                    // 普通格：消费物理格（跳过 spurious vMerge continue）
                    while (
                        physIdx < cells.length &&
                        (() => {
                            const c = cells[physIdx];
                            const tcPr = c.getElementsByTagName('w:tcPr')[0] as Element | undefined;
                            const vm = tcPr?.getElementsByTagName('w:vMerge')[0] as Element | undefined;
                            return vm !== undefined && vm.getAttribute('w:val') !== 'restart';
                        })() &&
                        !vMergeActive[col]
                    ) {
                        //console.log(`[parseTable] r=${r} col=${col} physIdx=${physIdx} → skip spurious vMerge continue`);
                        physIdx++;
                    }

                    if (physIdx >= cells.length) break;

                    const cell = cells[physIdx];
                    const tcPr = cell.getElementsByTagName('w:tcPr')[0] as Element | undefined;
                    const gs = tcPr?.getElementsByTagName('w:gridSpan')[0] as Element | undefined;
                    const colSpan = gs ? Math.max(1, parseInt(gs.getAttribute('w:val') ?? '1', 10) || 1) : 1;
                    const effectiveSpan = Math.min(colSpan, totalCols - col);
                    const vMergeNode = tcPr?.getElementsByTagName('w:vMerge')[0] as Element | undefined;
                    const vMergeVal = vMergeNode?.getAttribute('w:val');
                    const isVMergeRestart = vMergeNode !== undefined && vMergeVal === 'restart';
                    const cellText = this.extractCellText(cell);

                    //console.log(`[parseTable] r=${r} col=${col} physIdx=${physIdx} vMerge=${vMergeVal ?? 'none'} colSpan=${colSpan} text="${cellText.slice(0, 20)}"`);

                    grid[r][col] = cellText;
                    for (let dc = 1; dc < effectiveSpan; dc++) {
                        if (col + dc < totalCols) grid[r][col + dc] = '[MERGE:H]';
                    }
                    if (isVMergeRestart) {
                        for (let dc = 0; dc < effectiveSpan; dc++) {
                            if (col + dc < totalCols) {
                                vMergeColSpan[col + dc] = effectiveSpan;
                                newVMergeActive[col + dc] = true;
                            }
                        }
                    }

                    physIdx++;
                    col += effectiveSpan;
                }
            }

            for (let c = 0; c < totalCols; c++) {
                vMergeActive[c] = newVMergeActive[c];
            }

            //console.log(`[parseTable] r=${r} grid: ${grid[r].join(' | ')}`);
            //console.log(`[parseTable] r=${r} newVMergeActive: [${newVMergeActive.join(', ')}]`);
        }

        // ── 输出 ──────────────────────────────────────────────
        let result = `[T${tableIndex + 1}:${directRows.length}x${totalCols}]\n`;
        for (let r = 0; r < directRows.length; r++) {
            const rowTag = r === 0
                ? `[T${tableIndex + 1}-R${r}|H]`
                : `[T${tableIndex + 1}-R${r}]`;
            result += `  ${rowTag} ${grid[r].join(' | ')}\n`;
        }

        //console.log(`[parseTable] result:\n${result}`);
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

        // 从 numberingMap 查询 numId + ilvl 对应的 numFmt
        if (numId && this.numberingMap[numId] && this.numberingMap[numId][ilvl]) {
            return this.numberingMap[numId][ilvl];
        }

        // 降级：有 numPr 但找不到格式定义时返回空字符串
        return '';
    }

    // 统计节点内所有 w:p 的数量（含嵌套），用于让 paragraphIndex 与 body.paragraphs 对齐
    // @param skipTableContent 是否跳过表格内的段落（true = 不计入表格内段落）
    private countParagraphs(node: Element, skipTableContent = false): number {
        let count = 0;
        const children = node.childNodes;
        for (let i = 0; i < children.length; i++) {
            const child = children[i] as Element;
            if (child.nodeType !== 1) continue;
            if (child.nodeName === 'w:p') {
                count++;
            } else if (child.nodeName === 'w:tbl' && skipTableContent) {
                continue; // ← 只跳过子节点里出现的 w:tbl（嵌套表格），对自身无效
            } else {
                count += this.countParagraphs(child, skipTableContent);
            }
        }
        return count;
    }

    // 检测段落是否是多段落 TOC 字段的起始标记
    private isTOCFieldStart(paragraph: Element): boolean {
        let hasBegin = false;
        let hasTOCInstr = false;
        let hasEnd = false;

        const runs = paragraph.getElementsByTagName('w:r');
        for (let i = 0; i < runs.length; i++) {
            const fldChar = runs[i].getElementsByTagName('w:fldChar')[0];
            const instrText = runs[i].getElementsByTagName('w:instrText')[0];

            if (fldChar) {
                const type = fldChar.getAttribute('w:fldCharType');
                if (type === 'begin') hasBegin = true;
                if (type === 'end') hasEnd = true;
            }
            if (instrText) {
                if (/^TOC\b/.test((instrText.textContent || '').trim())) {
                    hasTOCInstr = true;
                }
            }
        }

        // 多段落 TOC：有 begin + TOC 指令，但 end 在别的段落
        return hasBegin && hasTOCInstr && !hasEnd;
    }

    // 统计单个段落内所有 fldChar 的 begin/end 数量，用于跟踪嵌套深度
    private scanTOCFieldDepth(paragraph: Element): { begin: number; end: number } {
        let begin = 0;
        let end = 0;
        const runs = paragraph.getElementsByTagName('w:r');
        for (let i = 0; i < runs.length; i++) {
            const fldChar = runs[i].getElementsByTagName('w:fldChar')[0];
            if (!fldChar) continue;
            const type = fldChar.getAttribute('w:fldCharType');
            if (type === 'begin') begin++;
            else if (type === 'end') end++;
        }
        return { begin, end };
    }

    // 检测段落样式是否为 TOC 样式（如 TOC1, TOC2, 目录 1, 目录 2 等）
    private hasTOCStyle(paragraph: Element): boolean {
        const styleNodes = paragraph.getElementsByTagName('w:pStyle');
        if (styleNodes.length === 0) return false;

        let style = styleNodes[0].getAttribute('w:val') ?? '';

        // 尝试从 styleMap 解析出展示名
        if (this.styleMap[style]) {
            style = this.styleMap[style];
        }

        return /^TOC\b/i.test(style) || /^目录\s*\d/.test(style);
    }

    // 检测 w:sdt 是否包含 TOC（通过 w:docPartGallery 判断）
    private isSdtTOC(sdtNode: Element): boolean {
        const sdtPrNodes = sdtNode.getElementsByTagName('w:sdtPr');
        if (sdtPrNodes.length === 0) return false;

        const sdtPr = sdtPrNodes[0];
        const docPartObjNodes = sdtPr.getElementsByTagName('w:docPartObj');
        if (docPartObjNodes.length === 0) return false;

        const docPartObj = docPartObjNodes[0];
        const docPartGalleryNodes = docPartObj.getElementsByTagName('w:docPartGallery');
        if (docPartGalleryNodes.length === 0) return false;

        const val = docPartGalleryNodes[0].getAttribute('w:val') || '';
        return val === 'Table of Contents';
    }

    // 处理 sdtContent 内的块级子节点（w:p / w:tbl / w:sdt / w:ins / w:moveTo / w:customXml），复用主循环逻辑
    private async processSdtContent(
        sdtContent: Element,
        result: string,
        paragraphIndex: number,
        tableIndex: number,
        doc: Document,
    ): Promise<{ result: string; paragraphIndex: number; tableIndex: number }> {
        const children = sdtContent.childNodes;
        let out = result;
        let pIdx = paragraphIndex;
        let tIdx = tableIndex;

        for (let i = 0; i < children.length; i++) {
            const node = children[i] as Element;
            if (node.nodeType !== 1) continue;

            const nodeName = node.nodeName;

            if (nodeName === 'w:tbl') {
                this.listCounter = 0;
                this.lastListType = null;

                const tableDisplayIndex = pIdx + 1;
                if (this.includeTableParagraphs) {
                    const innerPCount = this.countParagraphs(node);
                    pIdx += innerPCount;
                }

                out += this.parseTable(node, tableDisplayIndex, tIdx) + '\n';
                tIdx++;
            } else if (nodeName === 'w:p') {
                const processed = await this.processParagraph(node, pIdx + 1, doc);
                if (processed) {
                    out += processed + '\n\n';
                }
                pIdx++;
            } else if (
                nodeName === 'w:ins' ||
                nodeName === 'w:moveTo' ||
                nodeName === 'w:customXml'
            ) {
                // Office JS body.paragraphs 包含这些容器内的段落，透明递归处理
                const r = await this.processSdtContent(node, out, pIdx, tIdx, doc);
                out = r.result;
                pIdx = r.paragraphIndex;
                tIdx = r.tableIndex;
            }
            // w:del / w:moveFrom：Office JS 不计入其段落，直接跳过
        }

        return { result: out, paragraphIndex: pIdx, tableIndex: tIdx };
    }

    /**
     * 将数字转换为字母序列（a, b, c, ..., z, aa, ab, ...）
     * @param num 数字（从 1 开始）
     * @param upperCase 是否大写
     */
    private numberToLetters(num: number, upperCase: boolean): string {
        let result = '';
        let n = num;
        while (n > 0) {
            n--;
            result = String.fromCharCode((upperCase ? 65 : 97) + (n % 26)) + result;
            n = Math.floor(n / 26);
        }
        return result;
    }

    /**
     * 将数字转换为罗马数字（I, II, III, IV, ...）
     * @param num 数字（从 1 开始），最大支持 3999
     */
    private numberToRoman(num: number): string {
        const values = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1];
        const symbols = ['M', 'CM', 'D', 'CD', 'C', 'XC', 'L', 'XL', 'X', 'IX', 'V', 'IV', 'I'];
        let result = '';
        let n = num;
        for (let i = 0; i < values.length; i++) {
            while (n >= values[i]) {
                result += symbols[i];
                n -= values[i];
            }
        }
        return result;
    }

    /**
     * 将数字转换为中文小写数字（一、二、三、...）
     * 支持 1-9999
     */
    private numberToChinese(num: number): string {
        const digits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
        const units = ['', '十', '百', '千'];
        if (num === 0) return '零';
        if (num < 0 || num > 9999) return num.toString();

        let result = '';
        let n = num;
        let unitIndex = 0;
        let zeroFlag = false;
        while (n > 0) {
            const d = n % 10;
            if (d === 0) {
                zeroFlag = true;
            } else {
                if (zeroFlag) {
                    result = '零' + result;
                    zeroFlag = false;
                }
                result = digits[d] + (unitIndex > 0 ? units[unitIndex] : '') + result;
            }
            n = Math.floor(n / 10);
            unitIndex++;
        }
        // 处理"一十" → "十"
        if (num >= 10 && num < 20 && result.startsWith('一')) {
            result = result.substring(1);
        }
        return result;
    }

    /**
     * 将数字转换为中文大写数字（壹、贰、叁、...）
     * 支持 1-9999
     */
    private numberToChineseTraditional(num: number): string {
        const digits = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'];
        const units = ['', '拾', '佰', '仟'];
        if (num === 0) return '零';
        if (num < 0 || num > 9999) return num.toString();

        let result = '';
        let n = num;
        let unitIndex = 0;
        let zeroFlag = false;
        while (n > 0) {
            const d = n % 10;
            if (d === 0) {
                zeroFlag = true;
            } else {
                if (zeroFlag) {
                    result = '零' + result;
                    zeroFlag = false;
                }
                result = digits[d] + (unitIndex > 0 ? units[unitIndex] : '') + result;
            }
            n = Math.floor(n / 10);
            unitIndex++;
        }
        if (num >= 10 && num < 20 && result.startsWith('壹')) {
            result = result.substring(1);
        }
        return result;
    }

    /**
     * 根据 numFmt 将列表序号转换为对应的显示格式
     * @param num 列表序号（从 1 开始）
     * @param numFmt OOXML 编号格式（decimal, lowerLetter, upperLetter, lowerRoman, upperRoman, bullet, none 等）
     */
    private formatListNumber(num: number, numFmt: string | null): string {
        switch (numFmt) {
            case 'decimal':
                return num.toString();
            case 'lowerLetter':
                return this.numberToLetters(num, false);
            case 'upperLetter':
                return this.numberToLetters(num, true);
            case 'lowerRoman':
                return this.numberToRoman(num).toLowerCase();
            case 'upperRoman':
                return this.numberToRoman(num);
            case 'ordinal':
                // 英文序数词（1st, 2nd, 3rd, 4th, ...）
                if (num % 100 >= 11 && num % 100 <= 13) return num + 'th';
                switch (num % 10) {
                    case 1: return num + 'st';
                    case 2: return num + 'nd';
                    case 3: return num + 'rd';
                    default: return num + 'th';
                }
            case 'decimalZero':
                // 01, 02, 03, ...（补零到两位数）
                return num.toString().padStart(2, '0');
            case 'ideographDigital':
            case 'chineseCounting':
                // 一、二、三、...
                return this.numberToChinese(num);
            case 'ideographLegalTraditional':
            case 'chineseLegalSimplified':
                // 壹、贰、叁、...
                return this.numberToChineseTraditional(num);
            case 'numberInDash':
            case 'decimalEnclosedCircle':
                // ①、②、③、...（带圈数字）
                if (num >= 1 && num <= 20) {
                    return String.fromCharCode(9311 + num);
                }
                return num.toString();
            case 'bullet':
            case 'none':
            case '':
                return num.toString();
            default:
                return num.toString();
        }
    }

    // 处理单个段落节点，返回格式化后的文本行（不含尾部换行）
    private paragraphPrefix(node: Element, displayIndex: number): string {
        if (!this.showParagraphNumber) return '';
        const paraId = extractParaIdFromWpElement(node);
        return formatParagraphAnchorPrefix(displayIndex, paraId);
    }

    private async processParagraph(node: Element, displayIndex: number, doc: Document): Promise<string> {
        const prefix = this.paragraphPrefix(node, displayIndex);

        // 原生 Word 图表（drawing 内 c:chart，非图片 blip）
        const chartRelId = this.extractChartRelId(node);
        if (chartRelId) {
            this.listCounter = 0;
            this.lastListType = null;
            const detail = this.describeChart(chartRelId);
            return `[${prefix}CHART] ${detail}`;
        }

        // 处理图片段落
        const imageIds = this.extractImageIds(node);
        if (imageIds.length > 0) {
            this.listCounter = 0;
            this.lastListType = null;
            for (const embedId of imageIds) {
                const imgData = await this.processImage(embedId);
                if (imgData) {
                    return `[${prefix}IMG] ${imgData}`;
                } else {
                    return `[${prefix}IMG:placeholder]`;
                }
            }
            return '';
        }

        // 样式名
        const styleNodes = node.getElementsByTagName('w:pStyle');
        let style = styleNodes.length > 0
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

        const numFmt = this.extractNumFmt(node, doc);
        const styleTag = this.resolveStyleTag(style, numFmt);

        // ── 列表序号逻辑 ──────────────────────────────
        let listNumber: number | null = null;
        let finalTag: string;
        if (styleTag === 'LB' || styleTag === 'LN') {
            if (this.lastListType === styleTag) {
                this.listCounter++;
            } else {
                this.listCounter = 1;
                this.lastListType = styleTag;
            }
            listNumber = this.listCounter;
            const formattedNum = this.formatListNumber(this.listCounter, numFmt);
            finalTag = `${styleTag}|${formattedNum}`;
        } else {
            this.listCounter = 0;
            this.lastListType = null;
            finalTag = styleTag;
        }

        // 提取文本（传入列表编号，用于书签信息）
        const text = this.extractParagraphText(node, listNumber).trim();
        if (!text) return '';

        return `[${prefix}${finalTag}] ${text}`;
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
            let tableIndex = 0;
            let inTOC = false;
            let tocDepth = 0;
            let tocByField = false;
            let tocMarkerOutput = false;

            const children = body.childNodes;

            for (let i = 0; i < children.length; i++) {
                const node = children[i] as Element;
                if (node.nodeType !== 1) continue;

                const nodeName = node.nodeName;

                // w:ins / w:moveTo / w:customXml：Office JS body.paragraphs 包含其内部段落
                // 透明容器，递归处理（复用 processSdtContent）
                if (
                    nodeName === 'w:ins' ||
                    nodeName === 'w:moveTo' ||
                    nodeName === 'w:customXml'
                ) {
                    const r = await this.processSdtContent(
                        node, result, paragraphIndex, tableIndex, doc as unknown as Document,
                    );
                    result = r.result;
                    paragraphIndex = r.paragraphIndex;
                    tableIndex = r.tableIndex;
                    continue;
                }

                // w:del / w:moveFrom：Office JS 不计入其段落，直接跳过
                // w:bookmarkStart / w:bookmarkEnd / w:sectPr 等：不含段落，跳过
                if (nodeName !== 'w:p' && nodeName !== 'w:tbl' && nodeName !== 'w:sdt') continue;

                // ── 结构化文档标签 (sdt) ────────────────────────
                if (nodeName === 'w:sdt') {
                    if (this.isSdtTOC(node)) {
                        const innerPCount = this.includeTableParagraphs
                            ? this.countParagraphs(node)
                            : this.countParagraphs(node, true);
                        const tocStartIndex = paragraphIndex + 1;
                        paragraphIndex += innerPCount;
                        const tocEndIndex = paragraphIndex;

                        const tocStartPrefix = this.showParagraphNumber ? `§${tocStartIndex}|` : '';
                        const tocEndPrefix = this.showParagraphNumber ? `§${tocEndIndex}|` : '';
                        result += `[${tocStartPrefix}TOC-START]\n\n`;
                        result += `[${tocEndPrefix}TOC-END]\n\n`;
                    } else {
                        const sdtContentNodes = node.getElementsByTagName('w:sdtContent');
                        if (sdtContentNodes.length > 0) {
                            const sdtContent = sdtContentNodes[0];
                            const r = await this.processSdtContent(
                                sdtContent, result, paragraphIndex, tableIndex, doc as unknown as Document,
                            );
                            result = r.result;
                            paragraphIndex = r.paragraphIndex;
                            tableIndex = r.tableIndex;
                        }
                    }
                    continue;
                }

                // ── 表格 ──────────────────────────────────────────
                if (nodeName === 'w:tbl') {
                    this.listCounter = 0;
                    this.lastListType = null;

                    const tableDisplayIndex = paragraphIndex + 1;
                    if (this.includeTableParagraphs) {
                        const innerPCount = this.countParagraphs(node);
                        paragraphIndex += innerPCount;
                    }

                    result += this.parseTable(node, tableDisplayIndex, tableIndex) + '\n';
                    tableIndex++;
                    continue;
                }

                // ── 段落 ──────────────────────────────────────────
                if (nodeName === 'w:p') {
                    paragraphIndex++;

                    const isTOCStart = this.isTOCFieldStart(node);
                    const hasTOC = isTOCStart || this.hasTOCStyle(node);
                    const fieldDepth = this.scanTOCFieldDepth(node);

                    if (!inTOC) {
                        if (isTOCStart) {
                            inTOC = true;
                            tocByField = true;
                            tocDepth = fieldDepth.begin - fieldDepth.end;
                            tocMarkerOutput = false;
                        } else if (this.hasTOCStyle(node)) {
                            inTOC = true;
                            tocByField = false;
                            tocDepth = 0;
                            tocMarkerOutput = false;
                        }
                    } else if (tocByField) {
                        tocDepth += fieldDepth.begin - fieldDepth.end;
                    }

                    if (inTOC) {
                        if (!tocMarkerOutput) {
                            const tocPrefix = this.showParagraphNumber ? `§${paragraphIndex}|` : '';
                            result += `[${tocPrefix}TOC-START]\n\n`;
                            tocMarkerOutput = true;
                        }

                        let exitTOC = false;
                        if (tocByField) {
                            exitTOC = tocDepth <= 0;
                        } else {
                            exitTOC = !hasTOC;
                        }

                        if (exitTOC) {
                            const tocEndIndex = tocByField ? paragraphIndex : paragraphIndex - 1;
                            const tocEndPrefix = this.showParagraphNumber ? `§${tocEndIndex}|` : '';
                            result += `[${tocEndPrefix}TOC-END]\n\n`;

                            inTOC = false;
                            tocByField = false;
                            tocDepth = 0;
                        } else {
                            continue;
                        }
                    }

                    const processed = await this.processParagraph(
                        node, paragraphIndex, doc as unknown as Document,
                    );
                    if (!processed) continue;

                    result += processed + '\n\n';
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
        this.chartParts = {};
        this.relationshipMap = {};
        this.styleMap = {};
        this.commentsMap = {};
        this.footnoteMap = {};
        this.endnoteMap = {};
        this.imageCounter = 1;
        this.chartCounter = 1;
        this.bookmarkCounter = 1;
        this.listCounter = 0;
        this.lastListType = null;
        this.includeTableParagraphs = true;
        this.numberingMap = {};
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