import { IMessageBody } from 'chat-list/types/chat';
import { chat } from 'chat-list/service/message';
import instruction from './prompts/instruction.md'
import { ITool } from 'chat-list/types/plugin';
import genExp from './prompts/function-prompt.md'
import { template } from 'chat-list/utils';

export const func = async ({ requirements, dataContext }: { requirements: string, dataContext: string }) => {
    const promp = template(genExp, {
        sheet_info: dataContext
    })
    const messages: IMessageBody[] = [{
        role: 'system',
        content: promp
    }, {
        role: 'user',
        content: 'User requirements: ' + requirements
    }]
    const { content } = await chat({ messages, temperature: 0 });
    return content;
}

export default {
    type: 'function',
    name: 'write_function',
    description: instruction,
    parameters: {
        "type": "object",
        "properties": {
            "requirements": {
                "type": "string",
                "description": `User requirements about writing Google function or formula.`
            }
        },
        "required": ['requirements', 'sheet_info']
    },
    func
} as unknown as ITool;
