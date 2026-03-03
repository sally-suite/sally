import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { getChunks, clearChunks, getFormat } from '../ooxml-chunk-store';
import { markdownToWordOOXML } from 'chat-list/utils/mark-to-ooxml';

export const main: ITool['func'] = async ({ context, position }: any): Promise<any> => {
    const { appendMsg } = context;
    const content = getChunks();
    const format = getFormat();
    
    if (!content) {
        return "Error: No chunks found. Please call `append_ooxml_chunk` first.";
    }

    try {
        let finalOoxml = content;
        
        // 如果格式是 markdown，需要转换为 OOXML
        if (format === 'markdown') {
            const ooxmlResults = await markdownToWordOOXML(content);
            if (ooxmlResults && ooxmlResults.length > 0) {
                // 对于 insertText，使用完整的 OOXML package（包含 media、styles 等）
                finalOoxml = ooxmlResults[0].ooxml;
            }
        }
        
        // 使用 insertText API，支持完整的 OOXML package
        const result = await docApi.insertText(finalOoxml, {
            type: 'ooxml',
            position: position || 'End'  // 默认插入到文档末尾
        });
        
        // Clear chunks after successful insertion
        clearChunks();
        return result;
    } catch (e: any) {

        return `Error: ${e.message}`;
    }
};

export default {
    "name": "commit_ooxml_insert",
    "description": "Insert the content accumulated via `append_ooxml_chunk` at the current cursor position. This tool inserts content at the cursor location, unlike `commit_ooxml_replace` which replaces existing OOXML content by searching for old_str. Use this tool when: (1) Markdown content contains images/mermaid diagrams requiring full OOXML package support, (2) you want to insert new content at cursor position, or (3) you want to replace selected text (set position='Replace' and select the text first). NOTE: When inserting content into existing document sections, avoid using Markdown heading syntax (# ## ###) in the generated content to maintain proper document hierarchy.",
    "parameters": {
        "type": "object",
        "properties": {
            "position": {
                "type": "string",
                "enum": ["End", "After", "Replace"],
                "description": "Where to insert the content. 'End' appends to document end, 'After' inserts after cursor position, 'Replace' replaces currently selected text. Default is 'End'. NOTE: 'Replace' only works if text is already selected - it does NOT search for text like `commit_ooxml_replace` does.",
                "default": "End"
            }
        },
        "required": []
    },
    func: main
} as unknown as ITool;
