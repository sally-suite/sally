import { chatByTemplate } from "chat-list/service/message"
import analyzeDocPrompt from '../prompts/analyze-doc.md'
import { IChatResult } from "chat-list/types/chat"

export const analyzeDocumentTitles = async (text: string, headLevel: number, callback?: (done: boolean, result: IChatResult, stop: () => void) => void) => {

    const result = await chatByTemplate(analyzeDocPrompt, {
        input: text,
        headLevel: headLevel + ''
    }, {
        stream: true,
    }, callback)

    return result
}

export function parseXmlToTitles(xmlContent: string): { level: number, text: string, index: number }[] {
    if (!xmlContent) {
        return [];
    }
    const titles = [];
    let index = 0;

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

    const incompleteRegex = /<h([1-6])([^>]*)>([^<]*?)(?!<\/h[1-6]>)/gi;

    incompleteRegex.lastIndex = 0;

    while ((match = incompleteRegex.exec(xmlContent)) !== null) {
        const level = parseInt(match[1]);
        const text = match[3].trim();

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
    const completeTitleRegex = /<title([^>]*)>([^<]*?)<\/title>/i;
    const completeMatch = completeTitleRegex.exec(xmlContent);

    if (completeMatch && completeMatch[2].trim()) {
        return completeMatch[2].trim();
    }

    const incompleteTitleRegex = /<title([^>]*)>([^<]*?)(?!<\/title>)/i;
    const incompleteMatch = incompleteTitleRegex.exec(xmlContent);

    if (incompleteMatch && incompleteMatch[2].trim()) {
        return incompleteMatch[2].trim();
    }

    return null;
}

