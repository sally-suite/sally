
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';

export const func = async ({ shapeId }: { shapeId: string }) => {
    const result = await slideApi.delete_shape(shapeId);
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'delete_shape',
    description: "Delete a shape from a slide.",
    parameters: {
        "type": "object",
        "properties": {
            "shapeId": { "type": "string" }
        },
        "required": ["shapeId"]
    },
    func
} as unknown as ITool;
