import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { getChunks, clearChunks, getFormat } from '../ooxml-chunk-store';
import { buildChatMessage } from 'chat-list/utils';

export const main: ITool['func'] = async ({ context, position }: any): Promise<any> => {
    const { appendMsg } = context;
    const content = getChunks();
    const format = getFormat();

    if (!content) {
        return "Error: No chunks found. Please call `append_ooxml_chunk` first.";
    }

    try {

        // 如果格式是 markdown，需要转换为 OOXML
        if (format === 'markdown') {
            await docApi.insertText(content, {
                type: 'markdown',  // 告诉 API 这是 markdown 格式，API 内部会处理转换
                position: position || 'End'  // 默认插入到文档末尾
            });
            appendMsg(buildChatMessage(content, 'text'))
        } else if (format === 'ooxml') {
            await docApi.insertText(content, {
                type: 'ooxml',  // 告诉 API 这是 markdown 格式，API 内部会处理转换
                position: position || 'End'  // 默认插入到文档末尾
            });
        }

        // Clear chunks after successful insertion
        clearChunks();
        return "Content inserted successfully.";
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
