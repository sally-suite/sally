// @ts-ignore
import { parse } from 'ooxml-to-latex'

export interface ContentItem {
    type: 'text' | 'formula' | 'paragraph_end';
    content: string;
    originalXML?: string;
}

export interface ParsedContent {
    plainText: string;
    parsedContent: ContentItem[];
    hasFormulas: boolean;
    ooxml: string;
}

export interface DocumentSelectedText {
    latexVersion: string;
    plainVersion: string;
    hasFormulas: boolean;
    parsedContent: ContentItem[];
}

export interface SelectionData {
    isEmpty: boolean;
    plainText: string;
    ooxml: string;
}

/**
 * 清理和标准化XML内容（轻量版，保护公式内容）
 */
function cleanXMLContent(xml: string): string {
    // 移除XML声明
    let cleaned = xml.replace(/<\?xml[^>]*\?>/g, '');

    // 只移除根元素的命名空间声明，保护内部内容
    cleaned = cleaned.replace(/(<[^>]*?)xmlns[^=]*="[^"]*"([^>]*>)/g, '$1$2');

    // 只处理非公式区域的自闭合标签
    // 先标记公式区域
    const formulaRegex = /<m:oMath[^>]*>.*?<\/m:oMath>/gs;
    const formulas: string[] = [];
    let formulaIndex = 0;

    // 替换公式为占位符
    cleaned = cleaned.replace(formulaRegex, () => {
        const placeholder = `__FORMULA_PLACEHOLDER_${formulaIndex}__`;
        formulas.push(RegExp.lastMatch);
        formulaIndex++;
        return placeholder;
    });

    // 在非公式区域处理自闭合标签
    cleaned = cleaned.replace(/<([^>]+)\/>/g, '<$1></$1>');

    // 恢复公式内容
    formulas.forEach((formula, index) => {
        cleaned = cleaned.replace(`__FORMULA_PLACEHOLDER_${index}__`, formula);
    });

    return cleaned;
}

/**
 * 提取文本内容，处理制表符和特殊字符
 */
function extractTextContent(textXML: string): string {
    let text = textXML;

    // 处理制表符
    text = text.replace(/<w:tab[^>]*\/?>.*?<\/w:tab>|<w:tab[^>]*\/>/g, '\t');

    // 处理换行符
    text = text.replace(/<w:br[^>]*\/?>.*?<\/w:br>|<w:br[^>]*\/>/g, '\n');

    // 处理空格
    text = text.replace(/<w:noBreakHyphen[^>]*\/?>.*?<\/w:noBreakHyphen>|<w:noBreakHyphen[^>]*\/>/g, '-');

    // 提取w:t标签中的文本
    const textMatches = text.match(/<w:t[^>]*>(.*?)<\/w:t>/gs) || [];
    let result = '';

    textMatches.forEach(match => {
        const content = match.replace(/<w:t[^>]*>(.*?)<\/w:t>/s, '$1');
        // 处理XML实体
        const decodedContent = content
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&amp;/g, '&')
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'");
        result += decodedContent;
    });

    return result;
}

/**
 * 解析段落内容
 */
export function parseParagraph(paragraphXML: string, result: ContentItem[]) {
    // 对于包含公式的段落，使用轻量清理
    const hasFormula = paragraphXML.includes('<m:oMath') || paragraphXML.includes('<m:oMathPara');
    const cleanedXML = hasFormula ? paragraphXML : cleanXMLContent(paragraphXML);

    // 提取段落内容
    const paragraphMatch = cleanedXML.match(/<w:p[^>]*>(.*?)<\/w:p>/s);
    if (!paragraphMatch) {
        return;
    }

    const content = paragraphMatch[1];
    const elements = extractElementsInOrder(content);

    elements.forEach(element => {
        if (element.type === 'text') {
            const text = extractTextContent(element.content);
            if (text.trim()) {
                result.push({
                    type: 'text',
                    content: text
                });
            }
        } else if (element.type === 'formula') {
            const oMathContent = extractOMathContent(element.originalXML || element.content);

            if (oMathContent) {
                try {
                    const latexFormula = parse(oMathContent);
                    result.push({
                        type: 'formula',
                        content: latexFormula,
                        originalXML: element.originalXML
                    });
                } catch (error) {
                    console.error(`Error parsing formula: ${error}`);
                    // 如果解析失败，尝试提取纯文本作为备用
                    const fallbackText = extractTextContent(element.originalXML || element.content);
                    if (fallbackText.trim()) {
                        result.push({
                            type: 'text',
                            content: fallbackText
                        });
                    }
                }
            }
        }
    });

    result.push({
        type: 'paragraph_end',
        content: '\n'
    });
}

/**
 * 提取oMath内容
 */
export function extractOMathContent(xmlString: string): string | null {
    if (!xmlString) return null;

    // 首先尝试提取oMathPara
    let oMathMatch = xmlString.match(/<m:oMathPara[^>]*>(.*?)<\/m:oMathPara>/s);
    if (oMathMatch) {
        // 在oMathPara中查找oMath
        const oMathInPara = oMathMatch[1].match(/<m:oMath[^>]*>.*?<\/m:oMath>/s);
        if (oMathInPara) {
            return oMathInPara[0];
        }
    }

    // 直接查找oMath
    oMathMatch = xmlString.match(/<m:oMath[^>]*>.*?<\/m:oMath>/s);
    return oMathMatch ? oMathMatch[0] : null;
}

/**
 * 解析OOXML内容
 */
export function parseOOXMLContent(ooxmlString: string): ContentItem[] {
    const result: ContentItem[] = [];

    if (!ooxmlString || !ooxmlString.trim()) {
        return result;
    }

    try {
        // 使用 DOMParser 解析 XML
        const { DOMParser } = require('@xmldom/xmldom');
        const parser = new DOMParser();
        const doc = parser.parseFromString(ooxmlString, 'text/xml');

        // 尝试找到 w:body 元素
        let bodyElement = doc.getElementsByTagName('w:body')[0];

        // 如果没有找到 w:body，尝试使用整个文档
        if (!bodyElement) {
            bodyElement = doc.documentElement;
        }

        if (!bodyElement) {
            // 降级到原来的正则表达式方法
            return parseOOXMLContentFallback(ooxmlString);
        }

        // 遍历 body 的子节点
        const children = bodyElement.childNodes;
        for (let i = 0; i < children.length; i++) {
            const node = children[i] as any;
            if (node.nodeType !== 1) continue; // 跳过非元素节点

            const nodeName = node.nodeName;

            // 处理段落 w:p
            if (nodeName === 'w:p') {
                parseParagraphNode(node, result);
            }
            // 处理块级公式 m:oMathPara
            else if (nodeName === 'm:oMathPara') {
                const mathNodes = node.getElementsByTagName('m:oMath');
                for (let j = 0; j < mathNodes.length; j++) {
                    const mathNode = mathNodes[j];
                    const oMathXml = serializeNode(mathNode);
                    try {
                        const latexFormula = parse(oMathXml);
                        result.push({
                            type: 'formula',
                            content: latexFormula,
                            originalXML: oMathXml
                        });
                    } catch (error) {
                        console.error('Error parsing formula:', error);
                    }
                }
                result.push({
                    type: 'paragraph_end',
                    content: '\n'
                });
            }
        }

        return result;
    } catch (error) {
        console.error('Error parsing OOXML with DOM:', error);
        // 降级到原来的正则表达式方法
        return parseOOXMLContentFallback(ooxmlString);
    }
}

/**
 * 序列化 DOM 节点为字符串
 */
function serializeNode(node: any): string {
    const { XMLSerializer } = require('@xmldom/xmldom');
    return new XMLSerializer().serializeToString(node);
}

/**
 * 解析段落节点（使用 DOM）
 */
function parseParagraphNode(paragraphNode: any, result: ContentItem[]) {
    const children = paragraphNode.childNodes;

    for (let i = 0; i < children.length; i++) {
        const child = children[i] as any;
        const nodeName = child.nodeName;

        // 处理文本运行 w:r
        if (nodeName === 'w:r') {
            const textNodes = child.getElementsByTagName('w:t');
            let text = '';
            for (let j = 0; j < textNodes.length; j++) {
                text += textNodes[j].textContent || '';
            }
            if (text.trim()) {
                result.push({
                    type: 'text',
                    content: text
                });
            }
        }
        // 处理超链接 w:hyperlink
        else if (nodeName === 'w:hyperlink') {
            const textNodes = child.getElementsByTagName('w:t');
            let text = '';
            for (let j = 0; j < textNodes.length; j++) {
                text += textNodes[j].textContent || '';
            }
            if (text.trim()) {
                result.push({
                    type: 'text',
                    content: text
                });
            }
        }
        // 处理内联公式 m:oMath
        else if (nodeName === 'm:oMath') {
            const oMathXml = serializeNode(child);
            try {
                const latexFormula = parse(oMathXml);
                result.push({
                    type: 'formula',
                    content: latexFormula,
                    originalXML: oMathXml
                });
            } catch (error) {
                console.error('Error parsing inline formula:', error);
                // 尝试提取文本作为备用
                const fallbackText = child.textContent || '';
                if (fallbackText.trim()) {
                    result.push({
                        type: 'text',
                        content: fallbackText
                    });
                }
            }
        }
        // 处理数学段落 m:oMathPara
        else if (nodeName === 'm:oMathPara') {
            const mathNodes = child.getElementsByTagName('m:oMath');
            for (let j = 0; j < mathNodes.length; j++) {
                const mathNode = mathNodes[j];
                const oMathXml = serializeNode(mathNode);
                try {
                    const latexFormula = parse(oMathXml);
                    result.push({
                        type: 'formula',
                        content: latexFormula,
                        originalXML: oMathXml
                    });
                } catch (error) {
                    console.error('Error parsing math para formula:', error);
                }
            }
        }
    }

    result.push({
        type: 'paragraph_end',
        content: '\n'
    });
}

/**
 * 降级方法：使用正则表达式解析（保留原有逻辑作为备用）
 */
function parseOOXMLContentFallback(ooxmlString: string): ContentItem[] {
    const result: ContentItem[] = [];

    // 检查是否包含公式，决定是否使用轻量清理
    const hasFormula = ooxmlString.includes('<m:oMath') || ooxmlString.includes('<m:oMathPara');
    const cleanedXML = hasFormula ? ooxmlString : cleanXMLContent(ooxmlString);

    // 尝试提取body内容
    let bodyContent = '';
    const bodyMatch = cleanedXML.match(/<w:body[^>]*>(.*?)<\/w:body>/s);
    if (bodyMatch) {
        bodyContent = bodyMatch[1];
    } else {
        // 如果没有body标签，直接使用整个内容
        bodyContent = cleanedXML;
    }

    // 提取段落
    const paragraphs = bodyContent.match(/<w:p[^>]*>.*?<\/w:p>/gs) || [];

    if (paragraphs.length === 0) {
        // 如果没有找到段落，尝试直接处理文本
        const directText = extractTextContent(bodyContent);
        if (directText.trim()) {
            result.push({
                type: 'text',
                content: directText
            });
        }
        return result;
    }

    paragraphs.forEach(paragraph => {
        parseParagraph(paragraph, result);
    });

    return result;
}

/**
 * 重构完整文本（LaTeX版本）
 */
export function reconstructCompleteText(parsedContent: ContentItem[]): string {
    return parsedContent.map(item => {
        switch (item.type) {
            case 'text':
                return item.content;
            case 'formula':
                return `$${item.content}$`;
            case 'paragraph_end':
                return item.content;
            default:
                return '';
        }
    }).join('');
}

/**
 * 获取纯文本版本
 */
export function getPlainTextVersion(parsedContent: ContentItem[]): string {
    return parsedContent.map(item => {
        switch (item.type) {
            case 'text':
                return item.content;
            case 'formula':
                return `[Formula: ${item.content}]`;
            case 'paragraph_end':
                return item.content;
            default:
                return '';
        }
    }).join('');
}

/**
 * 按顺序提取元素
 */
export function extractElementsInOrder(paragraphContent: string) {
    const elements: { type: 'text' | 'formula', content: string, originalXML?: string }[] = [];
    const mathMatches: { start: number, end: number, content: string }[] = [];

    // 首先查找oMathPara
    let mathParaRegex = /<m:oMathPara[^>]*>.*?<\/m:oMathPara>/gs;
    let match;

    while ((match = mathParaRegex.exec(paragraphContent)) !== null) {
        mathMatches.push({
            start: match.index,
            end: match.index + match[0].length,
            content: match[0]
        });
    }

    // 如果没有找到oMathPara，查找oMath
    if (mathMatches.length === 0) {
        let mathRegex = /<m:oMath[^>]*>.*?<\/m:oMath>/gs;
        while ((match = mathRegex.exec(paragraphContent)) !== null) {
            mathMatches.push({
                start: match.index,
                end: match.index + match[0].length,
                content: match[0]
            });
        }
    }

    mathMatches.sort((a, b) => a.start - b.start);
    let currentPos = 0;

    for (const mathMatch of mathMatches) {
        // 添加公式前的文本
        if (mathMatch.start > currentPos) {
            const beforeText = paragraphContent.substring(currentPos, mathMatch.start);
            if (beforeText.trim()) {
                elements.push({
                    type: 'text',
                    content: beforeText
                });
            }
        }

        // 添加公式
        elements.push({
            type: 'formula',
            content: '',
            originalXML: mathMatch.content
        });

        currentPos = mathMatch.end;
    }

    // 添加剩余的文本
    if (currentPos < paragraphContent.length) {
        const remainingText = paragraphContent.substring(currentPos);
        if (remainingText.trim()) {
            elements.push({
                type: 'text',
                content: remainingText
            });
        }
    }

    return elements;
}

/**
 * 处理选择数据的核心逻辑
 */
export function processSelectionData(selectionData: SelectionData): ParsedContent {
    if (selectionData.isEmpty) {
        return {
            plainText: '',
            parsedContent: [],
            hasFormulas: false,
            ooxml: ''
        };
    }

    try {
        const parsedContent = parseOOXMLContent(selectionData.ooxml);

        return {
            plainText: selectionData.plainText,
            parsedContent: parsedContent,
            hasFormulas: parsedContent.some(item => item.type === 'formula'),
            ooxml: selectionData.ooxml
        };
    } catch (error) {
        console.error('Error processing selection data:', error);
        // 返回备用结果
        return {
            plainText: selectionData.plainText,
            parsedContent: [{
                type: 'text',
                content: selectionData.plainText
            }],
            hasFormulas: false,
            ooxml: selectionData.ooxml
        };
    }
}

/**
 * 生成最终的文档选择文本结果
 */
export function generateDocumentSelectedText(content: ParsedContent): DocumentSelectedText {
    if (content.hasFormulas) {
        const latexText = reconstructCompleteText(content.parsedContent);
        const plainTextVersion = getPlainTextVersion(content.parsedContent);
        return {
            latexVersion: latexText,
            plainVersion: plainTextVersion,
            hasFormulas: true,
            parsedContent: content.parsedContent
        };
    } else {
        const plainTextVersion = getPlainTextVersion(content.parsedContent);
        return {
            latexVersion: plainTextVersion,
            plainVersion: plainTextVersion,
            hasFormulas: false,
            parsedContent: content.parsedContent
        };
    }
}