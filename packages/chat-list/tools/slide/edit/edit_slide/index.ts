import { ChatState, ITool } from "chat-list/types/plugin";
import { buildChatMessage } from "chat-list/utils";
import { Presentation } from 'lucide-react';
import slideApi from '@api/slide';
import scriptDescription from './promps/script-description.md';

/**
 * Strip 'async function main(slideApi, log) { ... }' from a code chunk.
 */
function stripMainFunction(code: string): string {
    const mainFuncRegex = /^\s*async\s+function\s+main\s*\([^)]*\)\s*\{([\s\S]*)\}\s*$/;
    const match = code.trim().match(mainFuncRegex);
    if (match) {
        return match[1].trim();
    }
    return code;
}

export const func = async ({
    code,
    explain = '',
    context
}: {
    code: string,
    explain: string,
    context: ChatState
}) => {
    const { appendMsg } = context;

    if (!code) {
        return `Sorry! No code provided for slide editing.`;
    }

    const resMsg = buildChatMessage(explain, 'text');
    appendMsg(resMsg);

    try {
        let executableCode = stripMainFunction(code);

        // Remove markdown code block wrapper if present
        const codeBlockMatch = executableCode.match(/```(?:javascript|js)?\s*([\s\S]*?)```/);
        if (codeBlockMatch) {
            executableCode = codeBlockMatch[1].trim();
        }

        const logs: string[] = [];
        const log = (...args: any[]) => {
            logs.push(args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' '));
        };

        // Always wrap in an async function main
        const execFunc = new Function('slideApi', 'log', `
            return (async function main(slideApi, log) {
                ${executableCode}
            })(slideApi, log)
        `);
        const result = await execFunc(slideApi, log);

        let response = `Slide edit code executed successfully!`;
        if (result !== undefined) {
            response += `\n\nResult:\n${JSON.stringify(result, null, 2)}`;
        }
        if (logs.length > 0) {
            response += `\n\nLogs:\n${logs.join('\n')}`;
        }
        return response;
    } catch (error: any) {
        console.error('Edit slide error:', error);
        return `Failed to edit slide: ${error.message}`;
    }
};

export default {
    type: 'function',
    name: 'edit_slide',
    icon: Presentation,
    description: "Edit PowerPoint slides by generating and executing JavaScript code. To provide immediate feedback, call this tool once for each slide or group of changes.",
    parameters: {
        "type": "object",
        "properties": {
            "code": {
                "type": "string",
                "description": "The slide editing script (JavaScript code). DO NOT wrap your code in a function. " + scriptDescription
            },
            'explain': {
                "type": "string",
                "description": "Short explanation of what this specific script does (e.g., 'Updating title on slide 2')."
            },
        },
        "required": [
            "code",
            "explain"
        ]
    },
    func
} as unknown as ITool;

