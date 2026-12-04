
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';
import { ShapeStyle } from 'chat-list/types/api/slide';

export const func = async ({ shapeId, params }: { shapeId: string, params: ShapeStyle }) => {
    const result = await slideApi.set_shape_style(shapeId, params);
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'set_shape_style',
    description: "Set the style (fill, border, shadow, opacity) of a shape.",
    parameters: {
        "type": "object",
        "properties": {
            "shapeId": { "type": "string" },
            "params": {
                "type": "object",
                "properties": {
                    "fillColor": { "type": "string" },
                    "fillType": { "enum": ["solid", "none", "transparent"] },
                    "borderColor": { "type": "string" },
                    "borderWidth": { "type": "number" },
                    "borderStyle": { "enum": ["solid", "dashed", "none"] },
                    "shadow": { "type": "boolean" },
                    "opacity": { "type": "number", "minimum": 0, "maximum": 1 }
                }
            }
        },
        "required": ["shapeId", "params"]
    },
    func
} as unknown as ITool;
