
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';

export const func = async ({ slideIds }: { slideIds: string[] }) => {
    const result = await slideApi.reorder_slides(slideIds);
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'reorder_slides',
    description: "Reorder slides by providing a new list of slide IDs in the desired order.",
    parameters: {
        "type": "object",
        "properties": {
            "slideIds": {
                "type": "array",
                "items": { "type": "string" },
                "description": "The complete list of slide IDs in the new order."
            }
        },
        "required": ["slideIds"]
    },
    func
} as unknown as ITool;
