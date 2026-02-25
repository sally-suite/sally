import { ITool, ChatState } from 'chat-list/types/plugin';
import {readOoxml} from 'chat-list/utils/ooxml-map';

export const main: ITool['func'] = async ({ context, ...options }: any): Promise<any> => {
    return await readOoxml(options);
};

export default {
    "name": "read_ooxml",
    "description": "Read Word document OOXML content. Supports three modes: 1) Full document (no parameters), 2) Specific range (view_range=[start, end]), 3) Smart locate (around_keyword='text'). Always returns line-numbered content for editing.",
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
                "description": "When using around_keyword, how many lines before/after to include (default: 50)",
                "default": 50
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
