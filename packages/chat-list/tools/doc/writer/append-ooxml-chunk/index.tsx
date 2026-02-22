import { ITool } from 'chat-list/types/plugin';
import { appendChunk, clearChunks } from '../ooxml-chunk-store';

export const main: ITool['func'] = async ({ context, text, is_first_chunk }: any): Promise<any> => {
    if (is_first_chunk) {
        clearChunks();
    }
    appendChunk(text || '');
    return "Chunk appended successfully. Call `append_ooxml_chunk` again if more chunks are needed, or call `commit_ooxml_replace` to finish.";
};

export default {
    "name": "append_ooxml_chunk",
    "description": "Append a chunk of OOXML (or any string) to the temporary store. Use this when the new_str for replacement is too long for a single tool call.",
    "parameters": {
        "type": "object",
        "properties": {
            "text": {
                "type": "string",
                "description": "The XML string chunk to append."
            },
            "is_first_chunk": {
                "type": "boolean",
                "description": "True if this is the first chunk of a new replacement operation, which will clear any previous state.",
                "default": false
            }
        },
        "required": ["text"]
    },
    func: main
} as unknown as ITool;
