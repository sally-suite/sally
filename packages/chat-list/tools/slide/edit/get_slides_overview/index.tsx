
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';

export const func = async () => {
    const result = await slideApi.get_slides_overview();
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'get_slides_overview',
    description: "Get a list of all slides in the current presentation with their slideId and slide number. Use this for planning operations.",
    parameters: {
        "type": "object",
        "properties": {},
        "required": []
    },
    func
} as unknown as ITool;
