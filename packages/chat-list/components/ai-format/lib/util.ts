import { chatByTemplate } from "chat-list/service/message"
import analyzeDocPrompt from '../prompts/analyze-doc.md'
import { IChatResult } from "chat-list/types/chat"

export const analyzeDocumentTitles = async (text: string, headLevel: number, callback?: (done: boolean, result: IChatResult, stop: () => void) => void) => {

    const result = await chatByTemplate(analyzeDocPrompt, {
        input: text,
        headLevel: headLevel + ''
    }, {
        model: 'gpt-4.1-mini',
        stream: true,
        temperature: 0.2
    }, callback)

    return result
}

export function parseXmlToTitles(xmlContent: string): { level: number, text: string, index: number }[] {
    if (!xmlContent) {
        return [];
    }
    const titles = [];
    let index = 0;

    // 正则表达式匹配 h1-h6 标签，包括可能不完整的情况
    // 优先匹配完整的标签对
    const completeRegex = /<h([1-6])([^>]*)>([^<]*?)<\/h[1-6]>/gi;

    let match;
    while ((match = completeRegex.exec(xmlContent)) !== null) {
        const level = parseInt(match[1]);
        const text = match[3].trim();

        if (text) {
            titles.push({
                level: level,
                text: text,
                index: index++
            });
        }
    }

    // 匹配可能不完整的标签（没有结束标签或内容被截断）
    const incompleteRegex = /<h([1-6])([^>]*)>([^<]*?)(?!<\/h[1-6]>)/gi;

    // 重置正则表达式的lastIndex
    incompleteRegex.lastIndex = 0;

    while ((match = incompleteRegex.exec(xmlContent)) !== null) {
        const level = parseInt(match[1]);
        const text = match[3].trim();

        // 检查这个标题是否已经被完整匹配处理过
        const alreadyExists = titles.some(title =>
            title.level === level && title.text === text
        );

        if (text && !alreadyExists) {
            titles.push({
                level: level,
                text: text,
                index: index++
            });
        }
    }

    return titles;
}

export function parseTitle(xmlContent: string) {
    // 匹配完整的title标签
    const completeTitleRegex = /<title([^>]*)>([^<]*?)<\/title>/i;
    const completeMatch = completeTitleRegex.exec(xmlContent);

    if (completeMatch && completeMatch[2].trim()) {
        return completeMatch[2].trim();
    }

    // 匹配可能不完整的title标签
    const incompleteTitleRegex = /<title([^>]*)>([^<]*?)(?!<\/title>)/i;
    const incompleteMatch = incompleteTitleRegex.exec(xmlContent);

    if (incompleteMatch && incompleteMatch[2].trim()) {
        return incompleteMatch[2].trim();
    }

    return null;
}

