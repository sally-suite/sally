
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';

export const func = async (params: { afterSlideId?: string, layoutName?: string, duplicateFromId?: string }) => {
    const result = await slideApi.add_slide(params);
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'add_slide',
    description: "Add a new slide to the presentation.",
    parameters: {
        "type": "object",
        "properties": {
            "afterSlideId": {
                "type": "string",
                "description": "Insert after this slide ID. If omitted, adds to the end."
            },
            "layoutName": {
                "type": "string",
                "description": "The name of the layout to use (e.g., 'Title Slide')."
            },
            "duplicateFromId": {
                "type": "string",
                "description": "Duplicate the specified slide."
            }
        },
        "required": []
    },
    func
} as unknown as ITool;
