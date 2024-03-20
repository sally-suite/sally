import { IMessageBody } from 'chat-list/types/chat';
import { chat } from 'chat-list/service/message';
import instruction from './instruction.md'
import { ChatState, ITool, IToolFunction } from 'chat-list/types/plugin';
import genExp from './prompts/function-prompt.md'
import { buildChatMessage, template } from 'chat-list/utils';

export const func: IToolFunction = async ({ function_code, explain, dataContext, context }: { function_code: string, explain: string, dataContext: string, context: ChatState }) => {
    // const promp = template(genExp, {
    //     sheet_info: dataContext
    // })
    // const messages: IMessageBody[] = [{
    //     role: 'system',
    //     content: promp
    // }, {
    //     role: 'user',
    //     content: 'User requirements: ' + requirements
    // }]
    // const { content } = await context.chat({ messages, temperature: 0 });
    // console.log(function_code, explain)
    // const { appendMsg } = context;
    const msg = "```\n" + function_code + "\n```\n" + explain;
    // appendMsg(buildChatMessage(msg))
    return msg;
}

export default {
    type: 'function',
    name: 'write_function',
    description: instruction,
    parameters: {
        "type": "object",
        "properties": {
            "function_code": {
                "type": "string",
                "description": `Google function or formula expression code.`
            },
            "explain": {
                "type": "string",
                "description": `Google function or formula expression explain.`
            }
        },
        "required": ['function_code', 'explain']
    },
    func
} as unknown as ITool;
