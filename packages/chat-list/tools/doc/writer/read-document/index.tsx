



import { ITool, ChatState } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import {readDoc} from 'chat-list/utils/ooxml-reader';

const MAX_LENGTH_THRESHOLD = 20000; // 50K characters threshold

export const main: ITool['func'] = async ({ context, ...options }: any): Promise<any> => {
    const {
        view_range = null,
        around_keyword = null,
        include_line_numbers = true,
        return_metadata = false,
        context_lines = 50
    } = options;

    // If user specified range or keyword, use readDoc directly
    if (view_range !== null || around_keyword !== null) {
        return await readDoc(options);
    }

    // Otherwise, check document length first
    const fullContent = await docApi.getDocumentContent();

    if (fullContent.length > MAX_LENGTH_THRESHOLD) {
        return `# Alert:\n\nThe document is too long (${Math.round(fullContent.length / 1000)}K characters, limit is ${Math.round(MAX_LENGTH_THRESHOLD / 1000)}K). \n\nPlease use the \`get_document_map\` tool first to understand the document structure, then call \`read_document\` with specific \`view_range\` or \`around_keyword\` parameters to read the relevant sections.\n\nExample:\n1. Call \`get_document_map\` to see the document overview\n2. Find the section you're interested in\n3. Call \`read_document\` with \`view_range=[start_line, end_line]\` or \`around_keyword="your keyword"\` to read that section`;
    }

    // Document is not too long, return full content with line numbers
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
    "description": "Read Word document content in Markdown format. Supports three modes: 1) Full document (no parameters), 2) Specific range (view_range=[start, end]), 3) Smart locate (around_keyword='text'). Always returns line-numbered content for editing.",
    "parameters": {
        "type": "object",
        "properties": {
            "view_range": {
                "type": "array",
                "items": { "type": "integer" },
                "description": "Optional: [start_line, end_line]. Use -1 for end to read to EOF. Overrides around_keyword.",
                "default": null
            },
            "around_keyword": {
                "type": "string",
                "description": "Optional: Find and read content around this keyword. Returns ±50 lines of context. Useful when you know what to find but not where.",
                "default": null
            },
            "context_lines": {
                "type": "integer",
                "description": "When using around_keyword, how many lines before/after to include (default: 100)",
                "default": 100
            },
            "include_line_numbers": {
                "type": "boolean",
                "default": true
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
