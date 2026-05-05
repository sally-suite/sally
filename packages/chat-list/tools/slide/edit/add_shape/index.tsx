
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';
import { ShapeStyle } from 'chat-list/types/api/slide';

export const func = async ({ slideId, params }: { slideId: string, params: any }) => {
    const result = await slideApi.add_shape(slideId, params);
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'add_shape',
    description: "Add a new shape (textbox, rectangle, ellipse, line, or image placeholder) to a slide.",
    parameters: {
        "type": "object",
        "properties": {
            "slideId": { "type": "string" },
            "params": {
                "type": "object",
                "properties": {
                    "type": { "enum": ["textbox", "rectangle", "ellipse", "line", "image"] },
                    "left": { "type": "number", "description": "Position from left in inches." },
                    "top": { "type": "number", "description": "Position from top in inches." },
                    "width": { "type": "number", "description": "Width in inches." },
                    "height": { "type": "number", "description": "Height in inches." },
                    "text": { "type": "string", "description": "Initial text content." },
                    "style": { "type": "object", "description": "Optional styling (fillColor, borderColor, font, align, etc.)" }
                },
                "required": ["type", "left", "top", "width", "height"]
            }
        },
        "required": ["slideId", "params"]
    },
    func
} as unknown as ITool;
