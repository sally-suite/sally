import { ITool } from 'chat-list/types/plugin';
import { appendTextChunk, clearTextChunks, getTextChunks } from '../text-chunk-store';
import { sanitizeText } from 'chat-list/utils';

export const main: ITool['func'] = async ({ context, text, is_first_chunk }: any): Promise<any> => {
    if (is_first_chunk) {
        clearTextChunks();
    }
    const content = sanitizeText(text || '');
    appendTextChunk(content);

    return `Text chunk appended successfully. Use \`commit_text_insert\` to insert the accumulated text at the cursor position or after an anchor.`;
};

export default {
    "name": "append_text_chunk",
    formatDisplayName: (args: any) => {
        const { text } = args;
        const total = getTextChunks().length;
        return `Append text chunk: "${text.slice(0, 10)}${text.length > 10 ? '...' : ''}" (Total: ${total + text.length})`;
    },
    "description": "Append a chunk of rich Markdown text (supporting tables, formulas, Mermaid, ECharts, etc.) to temporary store. Use this when content is too long (>2000 characters) for insert_element. Call append_text_chunk multiple times for different chunks, then call commit_text_insert to insert all chunks at once. Set is_first_chunk=true only on the first chunk of a new operation.",
    "parameters": {
        "type": "object",
        "properties": {
            "text": {
                "type": "string",
                "description": "The rich Markdown text chunk to append. Supports paragraphs, lists, tables, code blocks, LaTeX formulas, Mermaid diagrams, and ECharts. Each chunk should be around 1500-2000 characters. CRITICAL: Each chunk must be a complete, self-contained block. NEVER split within a paragraph, list item, table row, code block, formula, or other structural element. Always break chunks at natural boundaries: after a paragraph ends, after a complete list, after a full table, after a complete code block, etc."
            },
            "is_first_chunk": {
                "type": "boolean",
                "description": "True if this is the first chunk of a new insertion operation, which will clear any previous text chunks in the store.",
                "default": false
            }
        },
        "required": ["text"]
    },
    func: main
} as unknown as ITool;