import { ChatState, ITool } from "chat-list/types/plugin";
import instruction from './promps/instruction.excel.md';
import scriptDescription from './promps/script-description.excel.md';

// import { publish } from 'chat-list/msb/public'
import sheetApi from '@api/sheet';
import { buildChatMessage } from "chat-list/utils";
import { Code } from 'lucide-react';

/**
 * Code generation and run it in Google Apps Script
 */
export const func = async ({
    code,
    code_chunks,
    is_complete = true,
    chunk_id,
    chunk_index = 0,
    explain = '',
    context
}: {
    code?: string,
    code_chunks?: string[],
    is_complete?: boolean,
    chunk_id?: string,
    chunk_index?: number,
    explain: string,
    context: ChatState
}) => {
    // 合并代码片段
    let finalScript = code;

    // 从 code_chunks 合并代码
    if (code_chunks && code_chunks.length > 0) {
        finalScript = code_chunks.join('\n');
    }

    // 如果代码不完整，不执行，只返回确认信息
    if (is_complete === false) {
        // const chunkMsg = buildChatMessage(`Received code chunk ${chunk_index} (ID: ${chunk_id}). Waiting for remaining chunks...`, 'text');
        // context.appendMsg(chunkMsg);
        return `Code chunk ${chunk_index} received. Waiting for remaining code chunks before execution.`;
    }

    // 只在代码完整时执行
    if (finalScript) {
        const resMsg = buildChatMessage(`${explain}\n\`\`\`javascript\n${finalScript}\n\`\`\``, 'text');
        context.appendMsg(resMsg);

        try {
            const result = await sheetApi.runScript(finalScript);
            if (result) {
                // 检查是否包含日志
                const logs = result.logs;
                const executionResult = result.result;
                
                let message = 'Task done';
                
                // 如果有执行结果，添加到消息中
                if (executionResult !== undefined) {
                    message += `, the script execution result is ${JSON.stringify(executionResult)}`;
                }
                
                // 如果有日志，添加到消息中
                if (logs && logs.length > 0) {
                    message += `\n\nConsole logs:\n${logs.map((log: string, index: number) => `${index + 1}. ${log}`).join('\n')}`;
                }
                
                return message + '.';
            }
            return 'Task done, the script run completed.';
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
    icon: Code,
    description: instruction,
    parameters: {
        "type": "object",
        "properties": {
            "code": {
                "type": "string",
                "description": scriptDescription + "\n\n(Optional - use code_chunks for better handling of long code)"
            },
            "code_chunks": {
                "type": "array",
                "description": "Array of JavaScript code fragments.",
                "items": {
                    "type": "string",
                    "description": "Office Script code fragments, the same as code field rules. The code must be wrapped in a function named main."
                }
            },
            "is_complete": {
                "type": "boolean",
                "description": "Whether the code is complete. Set to false if more code will be generated in next calls. Default is true. Only executes when true.",
                "default": true
            },
            "chunk_id": {
                "type": "string",
                "description": "Unique identifier for this code generation task. Use same ID for all chunks of the same task."
            },
            "chunk_index": {
                "type": "number",
                "description": "Index of this chunk (0-based). Increment for each new chunk.",
                "default": 0
            },
            'explain': {
                "type": "string",
                "description": `Explain the python code using user's language`

            },
        },
        "required": []
    },
    func
} as unknown as ITool;
