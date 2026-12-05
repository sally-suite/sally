
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';

export const func = async (params: { find: string, replace: string, slideIds?: string[], matchCase?: boolean }) => {
    const result = await slideApi.find_replace_text(params);
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'find_replace_text',
    description: "Find and replace text across one or more slides.",
    parameters: {
        "type": "object",
        "properties": {
            "find": { "type": "string" },
            "replace": { "type": "string" },
            "slideIds": { "type": "array", "items": { "type": "string" }, "description": "Optional list of slide IDs. If omitted, search all slides." },
            "matchCase": { "type": "boolean" }
        },
        "required": ["find", "replace"]
    },
    func
} as unknown as ITool;
