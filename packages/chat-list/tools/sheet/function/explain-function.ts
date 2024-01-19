import { IMessageBody } from 'chat-list/types/chat';
import { chat } from 'chat-list/service/message';
import instruction from './prompts/instruction.md'
import { ITool } from 'chat-list/types/plugin';
import explainPrompt from './prompts/function-explain.md'
import { template } from 'chat-list/utils';

export const func = async ({ expression, context }: { expression: string, context: string }) => {
    const promp = template(explainPrompt, {
        sheet_info: context
    })
    const messages: IMessageBody[] = [{
        role: 'system',
        content: promp
    }, {
        role: 'user',
        content: 'Expression: ' + expression
    }]
    const { content } = await chat({ messages, temperature: 0 });
    return content;
}

export default {
    type: 'function',
    name: 'explain_function',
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
