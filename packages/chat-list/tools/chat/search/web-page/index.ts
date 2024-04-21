
import description from './description.md'
import { ITool } from 'chat-list/types/plugin';
import api from "@api/index";

export const func = async ({ input }: { input: string }) => {
    const result = await api.search({
        keyword: input
    })
    return result;
}

export default {
    type: 'function',
    name: 'search',
    description,
    parameters: {
        "type": "object",
        "properties": {
            "input": {
                "type": "string",
                "description": `keywords or url`
            },
        },
        "required": ['input']
    },
    func
} as unknown as ITool;

