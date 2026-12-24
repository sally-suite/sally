
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';

export const func = async ({ slideId, params }: { slideId: string, params: any }) => {
    const result = await slideApi.insert_image(slideId, params);
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'insert_image',
    description: "Insert an image into a slide at a specific position and size.",
    parameters: {
        "type": "object",
        "properties": {
            "slideId": { "type": "string" },
            "params": {
                "type": "object",
                "properties": {
                    "base64": { "type": "string", "description": "Base64 image data." },
                    "url": { "type": "string", "description": "Image URL." },
                    "left": { "type": "number" },
                    "top": { "type": "number" },
                    "width": { "type": "number" },
                    "height": { "type": "number" },
                    "altText": { "type": "string" }
                },
                "required": ["left", "top", "width", "height"]
            }
        },
        "required": ["slideId", "params"]
    },
    func
} as unknown as ITool;
