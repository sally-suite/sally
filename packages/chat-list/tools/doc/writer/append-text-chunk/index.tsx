import { ITool } from 'chat-list/types/plugin';
import { appendTextChunk, clearTextChunks } from '../text-chunk-store';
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
    "description": "Append a chunk of Markdown text to temporary store. Use this when content is too long (>2000 characters) for insert_text. Call append_text_chunk multiple times for different chunks, then call commit_text_insert to insert all chunks at once at the cursor position or after an anchor. Set is_first_chunk=true only on the first chunk of a new insertion operation.",
    "parameters": {
        "type": "object",
        "properties": {
            "text": {
                "type": "string",
                "description": "The Markdown text chunk to append. Each chunk should be around 1500-2000 characters to avoid JSON truncation."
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