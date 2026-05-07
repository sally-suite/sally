
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';

export const func = async (params: { slideIds?: string[], primaryColor?: string, fontFamily?: string }) => {
    const result = await slideApi.apply_theme(params);
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'apply_theme',
    description: "Apply a theme (primary color, font family) to one or more slides.",
    parameters: {
        "type": "object",
        "properties": {
            "slideIds": { "type": "array", "items": { "type": "string" }, "description": "Optional list of slide IDs. If omitted, applies to all slides." },
            "primaryColor": { "type": "string" },
            "fontFamily": { "type": "string" }
        },
        "required": []
    },
    func
} as unknown as ITool;
