import { ITool, ChatState } from 'chat-list/types/plugin';
import { getDocMap } from 'chat-list/utils/ooxml-reader';

export const main: ITool['func'] = async ({ context, ...options }: any): Promise<any> => {
    return await getDocMap(options);
};

export default {
    "name": "get_document_map",
    "displayName":"Analyze Document",
    "description": "Get a high-level overview of the document structure WITHOUT reading the full content. Returns: total paragraphs, sampled content preview anchors, keyword locations, headings, lists, and tables. Sampled lines include `@token` when present — use those tokens for paragraph writes (ANCHOR PROTOCOL). Use this FIRST for large documents, then use read_document with targeted anchors. Very efficient: returns <5KB even for 500-page documents.",
    "parameters": {
        "type": "object",
        "properties": {
            "sample_interval": {
                "type": "integer",
                "description": "Sample every N paragraphs/blocks (default: 100). Lower = more detail but larger response.",
                "default": 100
            },
            "keywords": {
                "type": "array",
                "items": { "type": "string" },
                "description": "Optional: keywords to search for. Returns anchors where found.",
                "default": []
            }
        },
        "required": []
    },
    func: main
} as unknown as ITool;