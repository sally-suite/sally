



import { ITool, ChatState } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import {readDoc} from 'chat-list/utils/ooxml-reader';

const MAX_LENGTH_THRESHOLD = 20000; // 50K characters threshold

export const main: ITool['func'] = async ({ context, ...options }: any): Promise<any> => {
    const {
        start_anchor = null,
        end_anchor = null,
        around_keyword = null,
        return_metadata = false,
        context_blocks = 50
    } = options;

    // If user specified range or keyword, use readDoc directly
    if (start_anchor !== null || end_anchor !== null || around_keyword !== null) {
        return await readDoc(options);
    }

    // Otherwise, check document length first
    const fullContent = await docApi.getDocumentContent();

    if (fullContent.length > MAX_LENGTH_THRESHOLD) {
        return `# Alert:\n\nThe document is too long (${Math.round(fullContent.length / 1000)}K characters, limit is ${Math.round(MAX_LENGTH_THRESHOLD / 1000)}K). \n\nPlease use the \`get_document_map\` tool first to understand the document structure, then call \`read_document\` with specific \`start_anchor\` and \`end_anchor\` or \`around_keyword\` parameters to read the relevant sections.\n\nExample:\n1. Call \`get_document_map\` to see the document overview\n2. Find the section you're interested in\n3. Call \`read_document\` with \`start_anchor="§1"\` and \`end_anchor="§10"\` or \`around_keyword="your keyword"\` to read that section`;
    }

    // Document is not too long, return full content
    // if (include_line_numbers) {
    //     const lines = fullContent.split('\n');
    //     const width = Math.max(4, lines.length.toString().length);
    //     const contentWithLineNumbers = lines.map((line, index) => {
    //         const lineNum = (index + 1).toString().padStart(width, ' ');
    //         return `${lineNum}\t${line}`;
    //     }).join('\n');
        
    //     return `# Reference:\n\n${contentWithLineNumbers}`;
    // }

    if(!fullContent) 
        return 'No content found in the document';

    return fullContent;
};

export default {
    "name": "read_document",
    "description": "Read Word document content in anchored Markdown format. Supports three modes: 1) Full document (no parameters), 2) Specific range (start_anchor='§1', end_anchor='§5'), 3) Smart locate (around_keyword='text'). Contains paragraph anchors (e.g., [§1|Normal]) required for modification tools.",
    "parameters": {
        "type": "object",
        "properties": {
            "start_anchor": {
                "type": "string",
                "description": "Optional: Starting anchor to read from (e.g. '§5'). Used with end_anchor. Overrides around_keyword.",
                "default": null
            },
            "end_anchor": {
                "type": "string",
                "description": "Optional: Ending anchor to stop reading at (e.g. '§15'). Used with start_anchor.",
                "default": null
            },
            "around_keyword": {
                "type": "string",
                "description": "Optional: Find and read content around this keyword. Returns surrounding context blocks. Useful when you know what to find but not where.",
                "default": null
            },
            "context_blocks": {
                "type": "integer",
                "description": "When using around_keyword, how many blocks/paragraphs before and after to include (default: 50)",
                "default": 50
            },
            "return_metadata": {
                "type": "boolean",
                "default": false
            }
        },
        "required": []
    },
    func: main
} as unknown as ITool;
