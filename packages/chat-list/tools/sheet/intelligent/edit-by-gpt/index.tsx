import { ITool } from 'chat-list/types/plugin';
import instruction from './instruction.md'

export const func = async (second) => {

    const prompt = await buildDataModeSystemMessage();
    const { content } = await this.chat(message.content, prompt);
    const newMsg = await this.transferForData(this.buildChatMessage(content));
    return newMsg;
}

export default {
    type: 'function',
    name: 'edit_by_gpt',
    description: instruction,
    parameters: {
        "type": "object",
        "properties": {
            "expression": {
                "type": "string",
                "description": `Expression user input`
            }
        },
        "required": ['expression']
    },
    func
} as unknown as ITool;
