import { ITool } from "chat-list/types/plugin";
import instruction from './promps/instruction.excel.md';
import scriptDescription from './promps/script-description.excel.md'

// import { publish } from 'chat-list/msb/public'
import sheetApi from '@api/sheet';

/**
 * Code generation and run it in Google Apps Script
 */
export const func = async ({ script }: { script: string }) => {
    // const code = extractCodeFromMd(script);
    if (script) {
        const result = await sheetApi.runScript(script);
        if (result) {
            return 'Script is\n```javascript\n' + script + '\n```\n' + `and the script execution result is ${JSON.stringify(result)}.`
        }
        return 'Script is\n```\n' + script + '\n```\nRun completed.';

    } else {
        return `Sorry! I can't generate the script code`;
    }
}

export default {
    type: 'function',
    name: 'code_interpreter',
    description: instruction,
    parameters: {
        "type": "object",
        "properties": {
            "script": {
                "type": "string",
                "description": scriptDescription
            },
        },
        "required": ['script']
    },
    func
} as unknown as ITool;
