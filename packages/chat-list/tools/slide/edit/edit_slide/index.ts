import { ChatState, ITool } from "chat-list/types/plugin";
import { buildChatMessage } from "chat-list/utils";
import { Presentation } from 'lucide-react';
import slideApi from '@api/slide';
import scriptDescription from './promps/script-description.md';

const chunkStore = new Map<string, string[]>();

export const func = async ({
    code_chunk,
    is_complete = true,
    chunk_id,
    chunk_index = 0,
    explain = '',
    context
}: {
    code_chunk?: string,
    is_complete?: boolean,
    chunk_id?: string,
    chunk_index?: number,
    explain: string,
    context: ChatState
}) => {
    const { appendMsg } = context;
    // Merge code chunks
    let finalCode = '';

    if (chunk_id) {
        if (!chunkStore.has(chunk_id)) {
            chunkStore.set(chunk_id, []);
        }
        const store = chunkStore.get(chunk_id)!;
        if (code_chunk) {
            store[chunk_index] = code_chunk;
        }

        if (is_complete === false) {
            return `Code chunk ${chunk_index} received. Waiting for remaining code chunks before execution.`;
        }

        finalCode = store.join('\n');
    } else {
        if (code_chunk) {
            finalCode = code_chunk;
        }

        // If code is incomplete, do not execute yet
        if (is_complete === false) {
            return `Code chunk ${chunk_index} received. Waiting for remaining code chunks before execution.`;
        }
    }

    if (!finalCode) {
        return `Sorry! I can't generate the slide code.`;
    }

    const resMsg = buildChatMessage(explain, 'text');
    appendMsg(resMsg);

    try {
        let executableCode = finalCode;

        // Remove markdown code block wrapper if present
        const codeBlockMatch = executableCode.match(/```(?:javascript|js)?\s*([\s\S]*?)```/);
        if (codeBlockMatch) {
            executableCode = codeBlockMatch[1].trim();
        }

        const logs: string[] = [];
        const log = (...args: any[]) => {
            logs.push(args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' '));
        };

        // Check if the code contains an async function main definition
        const hasMainFunc = /async\s+function\s+main\b/.test(executableCode);

        let result: any;
        if (hasMainFunc) {
            // Preserve the function definition and call it
            const execFunc = new Function('slideApi', 'log', `
                ${executableCode}
                return main(slideApi, log);
            `);
            result = await execFunc(slideApi, log);
        } else {
            // Fallback: wrap raw code in async IIFE
            const execFunc = new Function('slideApi', 'log', `
                return (async function(slideApi, log) {
                    ${executableCode}
                })(slideApi, log)
            `);
            result = await execFunc(slideApi, log);
        }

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
    description: "Edit PowerPoint slides by generating and executing JavaScript code that calls the slideApi. Use this for complex editing tasks that involve multiple steps or logic.",
    parameters: {
        "type": "object",
        "properties": {
            "chunk_id": {
                "type": "string",
                "description": "Unique identifier for this code generation task. Use same ID for all chunks of the same task."
            },
            "chunk_index": {
                "type": "number",
                "description": "Index of this chunk (0-based). Increment for each new chunk.",
                "default": 0
            },
            "code_chunk": {
                "type": "string",
                "description": "A part of the slide editing script (JavaScript code). All chunks will be concatenated in order to form the final script body. " + scriptDescription
            },
            "is_complete": {
                "type": "boolean",
                "description": "Whether the code is complete. Set to false if more code will be generated in next calls. Default is true. Only executes when true.",
                "default": true
            },
            'explain': {
                "type": "string",
                "description": "Slide editing explanation."
            },
        },
        "required": [
            "chunk_id",
            "chunk_index",
            "code_chunk",
            "is_complete",
            "explain"
        ]
    },
    func
} as unknown as ITool;

