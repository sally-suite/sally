import { ITool, ChatState } from 'chat-list/types/plugin';
import docApi from '@api/doc';

export const main: ITool['func'] = async ({ context, ...options }: any): Promise<any> => {
    return await docApi.ooxmlReplace(options);
};

export default {
    "name": "ooxml_replace",
    "description": "Replace OOXML content with exact string matching. Must call read_ooxml or get_document_map first.",
    "parameters": {
        "type": "object",
        "properties": {
            "old_str": {
                "type": "string",
                "description": "Exact string to replace (copy from read_ooxml output, excluding line numbers)"
            },
            "new_str": {
                "type": "string",
                // Surface warnings and guidance to split large replacements
                "description": "Replacement string (must be valid XML). WARNING: If the new string is very long (e.g., > 2000 chars or spanning many paragraphs), DO NOT replace it all in a single call. Break your replacements down into multiple smaller `ooxml_replace` tool calls to avoid length limit truncation."
            },
            "expected_count": {
                "type": "integer",
                "description": "Optional: expected occurrences for validation",
                "default": null
            }
        },
        "required": ["old_str", "new_str"]
    },
    func: main
} as unknown as ITool;
