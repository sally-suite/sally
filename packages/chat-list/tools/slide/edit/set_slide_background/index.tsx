
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';

export const func = async ({ slideId, params }: { slideId: string, params: any }) => {
    const result = await slideApi.set_slide_background(slideId, params);
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'set_slide_background',
    description: "Set the background color or image of a slide.",
    parameters: {
        "type": "object",
        "properties": {
            "slideId": { "type": "string" },
            "params": {
                "type": "object",
                "properties": {
                    "type": { "enum": ["color", "image", "none"] },
                    "color": { "type": "string", "description": "Hex color code for type 'color'." },
                    "imageBase64": { "type": "string", "description": "Base64 data for type 'image'." }
                },
                "required": ["type"]
            }
        },
        "required": ["slideId", "params"]
    },
    func
} as unknown as ITool;
