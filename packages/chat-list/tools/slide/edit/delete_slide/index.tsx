
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';

export const func = async ({ slideId }: { slideId: string }) => {
    const result = await slideApi.delete_slide(slideId);
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'delete_slide',
    description: "Delete a slide from the presentation.",
    parameters: {
        "type": "object",
        "properties": {
            "slideId": {
                "type": "string",
                "description": "The ID of the slide to delete."
            }
        },
        "required": ["slideId"]
    },
    func
} as unknown as ITool;
