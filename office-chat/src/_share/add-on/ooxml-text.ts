/// <reference types="office-js" />
// @ts-ignore
import { parse } from 'ooxml-to-latex'

interface ContentItem {
    type: 'text' | 'formula' | 'paragraph_end';
    content: string;
    originalXML?: string;
}

interface ParsedContent {
    plainText: string;
    parsedContent: ContentItem[];
    hasFormulas: boolean;
    ooxml: string;
}

async function getCompleteContent(): Promise<ParsedContent> {
    return await Word.run(async (context) => {
        const selection = context.document.getSelection();
        selection.load(['isEmpty', 'text']);
        await context.sync();

        if (selection.isEmpty) {
            return {
                plainText: '',
                parsedContent: [],
                hasFormulas: false,
                ooxml: ''
            };
        }

        const ooxml = selection.getOoxml();
        await context.sync();
        const xmlContent = ooxml.value;
        const parsedContent = parseOOXMLContent(xmlContent);

        return {
            plainText: selection.text,
            parsedContent: parsedContent,
            hasFormulas: parsedContent.some(item => item.type === 'formula'),
            ooxml: xmlContent
        };
    });
}

function parseParagraph(paragraphXML: string, result: ContentItem[]) {
    const content = paragraphXML.replace(/<w:p[^>]*>(.*?)<\/w:p>/s, '$1');
    const elements = extractElementsInOrder(content);

    elements.forEach(element => {
        if (element.type === 'text') {
            const textMatches = element.content.match(/<w:t[^>]*>(.*?)<\/w:t>/gs) || [];
            textMatches.forEach(textMatch => {
                const text = textMatch.replace(/<w:t[^>]*>(.*?)<\/w:t>/s, '$1');
                if (text.trim()) {
                    result.push({
                        type: 'text',
                        content: text
                    });
                }
            });
        } else if (element.type === 'formula') {
            //console.log(`Found formula XML: ${element.originalXML}`);
            const oMathContent = extractOMathContent(element.originalXML);
            //console.log(`Extracted oMath content: ${oMathContent}`);

            if (oMathContent) {
                try {
                    const latexFormula = parse(oMathContent);
                    //console.log(`Parsed formula: ${latexFormula}`);
                    result.push({
                        type: 'formula',
                        content: latexFormula,
                        originalXML: element.originalXML
                    });
                } catch (error) {
                    console.error(`Error parsing formula: ${error}`);
                    result.push({
                        type: 'formula',
                        content: '',
                        originalXML: element.originalXML
                    });
                }
            }
        }
    });

    result.push({
        type: 'paragraph_end',
        content: '\n'
    });
}

function extractOMathContent(xmlString: string): string | null {
    const oMathMatch = xmlString.match(/<m:oMath>.*?<\/m:oMath>/s);
    return oMathMatch ? oMathMatch[0] : null;
}

function parseOOXMLContent(ooxmlString: string): ContentItem[] {
    const result: ContentItem[] = [];
    const bodyMatch = ooxmlString.match(/<w:body[^>]*>(.*?)<\/w:body>/s);
    if (!bodyMatch) return result;

    const bodyContent = bodyMatch[1];
    const paragraphs = bodyContent.match(/<w:p[^>]*>.*?<\/w:p>/gs) || [];

    paragraphs.forEach(paragraph => {
        parseParagraph(paragraph, result);
    });

    return result;
}

function reconstructCompleteText(parsedContent: ContentItem[]): string {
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

function getPlainTextVersion(parsedContent: ContentItem[]): string {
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

function extractElementsInOrder(paragraphContent: string) {
    const elements: { type: 'text' | 'formula', content: string, originalXML?: string }[] = [];
    const mathMatches: { start: number, end: number, content: string }[] = [];

    let mathParaRegex = /<m:oMathPara[^>]*>.*?<\/m:oMathPara>/gs;
    let match;

    while ((match = mathParaRegex.exec(paragraphContent)) !== null) {
        mathMatches.push({
            start: match.index,
            end: match.index + match[0].length,
            content: match[0]
        });
    }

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
        if (mathMatch.start > currentPos) {
            const beforeText = paragraphContent.substring(currentPos, mathMatch.start);
            if (beforeText.trim()) {
                elements.push({
                    type: 'text',
                    content: beforeText
                });
            }
        }

        elements.push({
            type: 'formula',
            content: '',
            originalXML: mathMatch.content
        });

        currentPos = mathMatch.end;
    }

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

interface DocumentSelectedText {
    latexVersion: string;
    plainVersion: string;
    hasFormulas: boolean;
    parsedContent: ContentItem[];
}

export async function getDocumentSelectedText(): Promise<DocumentSelectedText | null> {
    try {
        const content = await getCompleteContent();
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
            return {
                latexVersion: content.plainText,
                plainVersion: content.plainText,
                hasFormulas: false,
                parsedContent: content.parsedContent
            };
        }
    } catch (error) {
        console.error("处理内容时出错:", error);
        return null;
    }
}
