
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';

export const func = async ({ shapeId, text }: { shapeId: string, text: string }) => {
    const result = await slideApi.set_text(shapeId, text);
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'set_text',
    description: "Set the plain text content of a shape. This replaces any existing text.",
    parameters: {
        "type": "object",
        "properties": {
            "shapeId": { "type": "string" },
            "text": { "type": "string" }
        },
        "required": ["shapeId", "text"]
    },
    func
} as unknown as ITool;
