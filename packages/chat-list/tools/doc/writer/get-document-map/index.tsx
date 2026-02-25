import { ITool, ChatState } from 'chat-list/types/plugin';
import { getMarkdownMap } from 'chat-list/utils/md-map';

export const main: ITool['func'] = async ({ context, ...options }: any): Promise<any> => {
    return await getMarkdownMap(options);
};

export default {
    "name": "get_document_map",
    "displayName":"Analyze Document",
    "description": "Get a high-level overview of the document structure WITHOUT reading the full content. Returns: total lines, sampled content previews, keyword locations, headings, code blocks, lists, and tables. Use this FIRST for large documents to understand what's where, then use read_document with targeted ranges. Very efficient: returns <5KB even for 500-page documents.",
    "parameters": {
        "type": "object",
        "properties": {
            "sample_interval": {
                "type": "integer",
                "description": "Sample every N lines (default: 100). Lower = more detail but larger response.",
                "default": 100
            },
            "keywords": {
                "type": "array",
                "items": { "type": "string" },
                "description": "Optional: keywords to search for. Returns line numbers where found.",
                "default": []
            }
        },
        "required": []
    },
    func: main
} as unknown as ITool;