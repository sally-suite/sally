import { ChatState, ITool } from "chat-list/types/plugin";
import instruction from './promps/instruction.vsto.md';
import scriptDescription from './promps/script-description.vsto.md';

// import { publish } from 'chat-list/msb/public'
import sheetApi from '@api/sheet';
import { buildChatMessage } from "chat-list/utils";
import { Code } from 'lucide-react';

/**
 * Code generation and run it in VSTO C# with dynamic types
 */
export const func = async ({ code, explain, context }: { code: string, explain: string, context: ChatState }) => {
    // const code = extractCodeFromMd(script);
    if (code) {
        const resMsg = buildChatMessage(`${explain}\n\`\`\`csharp\n${code}\n\`\`\``, 'text');
        context.appendMsg(resMsg);

        const result = await sheetApi.runScript(code);
        if (result) {
            return `Task done, the script execution result is ${JSON.stringify(result)}.`;
        }
        return 'Task done, the script run completed.';

    } else {
        return `Sorry! I can't generate the script code`;
    }
};

export default {
    type: 'function',
    name: 'code_interpreter',
    icon: Code,
    description: instruction,
    parameters: {
        "type": "object",
        "properties": {
            "code": {
                "type": "string",
                "description": scriptDescription
            },
            'explain': {
                "type": "string",
                "description": `Explain the C# code using user's language`

            },
        },
        "required": ['code']
    },
    func
} as unknown as ITool;
