
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';

export const func = async ({ shapeId, params }: { shapeId: string, params: any }) => {
    const result = await slideApi.set_text_style(shapeId, params);
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'set_text_style',
    description: "Set advanced text styles (font, size, bold, italic, color, alignment) for a shape.",
    parameters: {
        "type": "object",
        "properties": {
            "shapeId": { "type": "string" },
            "params": {
                "type": "object",
                "properties": {
                    "paragraphIndex": { "type": "number" },
                    "runIndex": { "type": "number" },
                    "font": {
                        "type": "object",
                        "properties": {
                            "name": { "type": "string" },
                            "size": { "type": "number" },
                            "bold": { "type": "boolean" },
                            "italic": { "type": "boolean" },
                            "color": { "type": "string", "description": "Hex color code." }
                        }
                    },
                    "alignment": { "enum": ["left", "center", "right", "justify"] }
                }
            }
        },
        "required": ["shapeId", "params"]
    },
    func
} as unknown as ITool;
