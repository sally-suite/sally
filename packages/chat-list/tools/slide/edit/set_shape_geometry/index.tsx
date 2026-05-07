
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';

export const func = async ({ shapeId, params }: { shapeId: string, params: any }) => {
    const result = await slideApi.set_shape_geometry(shapeId, params);
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'set_shape_geometry',
    description: "Update the position, size, and rotation of a shape. All dimensions are in inches.",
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
                    "rotation": { "type": "number" }
                }
            }
        },
        "required": ["shapeId", "params"]
    },
    func
} as unknown as ITool;
