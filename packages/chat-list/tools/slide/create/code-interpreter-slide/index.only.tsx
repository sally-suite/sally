import { ChatState, ITool } from "chat-list/types/plugin";
import instruction from './promps/instruction.only.md';
import scriptDescription from './promps/script-description.only.md';

import api from '@api/slide';
import { buildChatMessage } from "chat-list/utils";
import { Presentation } from 'lucide-react';

/**
 * Code generation and run it in ONLYOFFICE plugin runtime (Presentation)
 */
export const func = async ({ code, explain, context }: { code: string, explain: string, context: ChatState }) => {
    if (code) {

        const resMsg = buildChatMessage(`${explain || ''}\n\`\`\`javascript\n${code}\n\`\`\``, 'text');
        context.appendMsg(resMsg);

        try {
            const result: any = await (api as any).runScript(code);
            if (result) {
                if (result.error) {
                    return `Error executing script: ${result.error}`;
                }
                const logs = result.logs;
                const executionResult = result.result;

                let message = 'Task done';

                if (executionResult !== undefined) {
                    message += `, the script execution result is ${JSON.stringify(executionResult)}`;
                }

                if (logs && logs.length > 0) {
                    message += `\n\nConsole logs:\n${logs.map((log: string, index: number) => `${index + 1}. ${log}`).join('\n')}`;
                }

                return message + '.';
            }
            return 'Task done, script run completed.';
        } catch (error: any) {
            return `Error executing script: ${error.message}`;
        }

    } else {
        return `Sorry! I can't generate the script code`;
    }
};

export default {
    type: 'function',
    name: 'code_interpreter',
    icon: Presentation,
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
                "description": `Explain the ONLYOFFICE javascript code using user's language`

            },
        },
        "required": ['code']
    },
    func
} as unknown as ITool;
