
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';

export const func = async ({ slideId }: { slideId: string }) => {
    const result = await slideApi.get_slide_detail(slideId);
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'get_slide_detail',
    description: "Get detailed information about a specific slide, including its shapes, positions, sizes, and text content.",
    parameters: {
        "type": "object",
        "properties": {
            "slideId": {
                "type": "string",
                "description": "The unique ID of the slide."
            }
        },
        "required": ["slideId"]
    },
    func
} as unknown as ITool;
