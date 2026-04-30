
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';

export const func = async ({ slideId, params }: { slideId: string, params: any }) => {
    const result = await slideApi.add_table(slideId, params);
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'add_table',
    description: "Add a table to a slide.",
    parameters: {
        "type": "object",
        "properties": {
            "slideId": { "type": "string" },
            "params": {
                "type": "object",
                "properties": {
                    "rows": { "type": "number" },
                    "cols": { "type": "number" },
                    "data": { "type": "array", "items": { "type": "array", "items": { "type": "string" } }, "description": "2D array of strings for initial cell content." },
                    "left": { "type": "number" },
                    "top": { "type": "number" },
                    "width": { "type": "number" },
                    "height": { "type": "number" }
                },
                "required": ["rows", "cols", "left", "top", "width", "height"]
            }
        },
        "required": ["slideId", "params"]
    },
    func
} as unknown as ITool;
