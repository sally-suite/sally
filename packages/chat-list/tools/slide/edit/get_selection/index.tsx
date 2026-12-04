
import { ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';

export const func = async () => {
    const result = await slideApi.get_selection();
    return JSON.stringify(result);
};

export default {
    type: 'function',
    name: 'get_selection',
    description: "Get the current selection in PowerPoint, including selected slides and shapes.",
    parameters: {
        "type": "object",
        "properties": {},
        "required": []
    },
    func
} as unknown as ITool;
