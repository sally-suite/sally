import { ITool } from 'chat-list/types/plugin';
import { appendChunk, clearChunks } from '../ooxml-chunk-store';

export const main: ITool['func'] = async ({ context, text, is_first_chunk, format }: any): Promise<any> => {
    if (is_first_chunk) {
        clearChunks();
    }
    // format 可以是 'ooxml' 或 'markdown'，默认为 'ooxml'
    const result = appendChunk(text || '', format || 'ooxml');
    
    if (!result.success) {
        return result.error;
    }
    
    const formatHint = format === 'markdown' 
        ? "For Markdown with images/mermaid, use `commit_ooxml_replace` with use_insert=true to replace existing content, or use `commit_ooxml_insert` to insert at cursor position."
        : "Use `commit_ooxml_replace` to replace existing content, or `commit_ooxml_insert` to insert at cursor position.";
    
    return `Chunk appended successfully. ${formatHint}`;
};

export default {
    "name": "append_ooxml_chunk",
    "description": "Append a chunk of OOXML or Markdown to the temporary store. Use this when the content is too long for a single tool call. Supports two formats: 'ooxml' (direct OOXML markup) or 'markdown' (will be converted to OOXML automatically). CRITICAL: All chunks in a single append operation MUST use the same format. You cannot mix 'ooxml' and 'markdown' in one operation - choose one format and stick with it. If you need to change format, start a new operation with is_first_chunk=true. IMPORTANT: When inserting content into existing Word sections (e.g., adding content under a heading), avoid using Markdown heading syntax (# ## ###) in the generated content. Instead, use plain paragraphs to ensure proper integration with the existing document structure. For Markdown with images/mermaid diagrams, use `commit_ooxml_replace` with `use_insert=true` to replace existing content, or use `commit_ooxml_insert` to insert at cursor position.",
    "parameters": {
        "type": "object",
        "properties": {
            "text": {
                "type": "string",
                "description": "The content chunk to append. Can be OOXML markup or Markdown text depending on the 'format' parameter."
            },
            "is_first_chunk": {
                "type": "boolean",
                "description": "True if this is the first chunk of a new replacement operation, which will clear any previous state.",
                "default": false
            },
            "format": {
                "type": "string",
                "enum": ["ooxml", "markdown"],
                "description": "The format of the content. Use 'markdown' for simpler syntax - it supports formulas ($...$), tables, mermaid diagrams, etc. and will be automatically converted to OOXML. Use 'ooxml' for direct OOXML markup. Default is 'ooxml'.",
                "default": "ooxml"
            }
        },
        "required": ["text"]
    },
    func: main
} as unknown as ITool;
