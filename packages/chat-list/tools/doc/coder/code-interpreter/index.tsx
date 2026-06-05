import { ChatState, ITool } from "chat-list/types/plugin";
import instruction from './promps/instruction.md';
import scriptDescription from './promps/script-description.md';
// import { publish } from 'chat-list/msb/public'
import Api from '@api/doc';
import { buildChatMessage } from "chat-list/utils";
import { Code } from 'lucide-react';
/**
 * Code generation and run it in Google Apps Script
 */
export const func = async ({ code, explain, context }: { code: string, explain: string, context: ChatState }) => {
    // const code = extractCodeFromMd(script);
    if (code) {
        const resMsg = buildChatMessage(`${explain || ''}\n\`\`\`javascript\n${code}\n\`\`\``, 'text');
        context.appendMsg(resMsg);
        const result = await Api.runScript(code);
        if (result) {
            return `Task done,the script execution result is ${JSON.stringify(result)}.`;
        }
        return 'Task done,script run completed.';

    } else {
        return `Sorry! I can't generate the script code`;
    }
};

export default {
    type: 'function',
    name: 'code_interpreter',
    description: instruction,
    tip: 'I want to update data,',
    icon: Code,
    parameters: {
        "type": "object",
        "properties": {
            "code": {
                "type": "string",
                "description": scriptDescription
            },
            'explain': {
                "type": "string",
                "description": `Explain the code using user's language`
            },
        },
        "required": ['code']
    },
    func
} as unknown as ITool;
