
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';
import { ShapeParams } from 'chat-list/types/api/slide';

export const func = async ({ shapeId, params }: { shapeId: string, params: Partial<ShapeParams> }) => {
    const result = await slideApi.update_shape(shapeId, params);
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'update_shape',
    description: "Update properties of an existing shape.",
    parameters: {
        "type": "object",
        "properties": {
            "shapeId": { "type": "string" },
            "params": {
                "type": "object",
                "properties": {
                    "left": { "type": "number" },
                    "top": { "type": "number" },
                    "width": { "type": "number" },
                    "height": { "type": "number" },
                    "rotation": { "type": "number" },
                    "text": { "type": "string" },
                    "style": { "type": "object" }
                }
            }
        },
        "required": ["shapeId", "params"]
    },
    func
} as unknown as ITool;
