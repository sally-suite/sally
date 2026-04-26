import { ChatState, ITool } from "chat-list/types/plugin";
import instruction from './promps/instruction.md';
import scriptDescription from './promps/script-description.md';
import { buildChatMessage, base64ToBlob } from "chat-list/utils";
import { Presentation } from 'lucide-react';
import pptxgen from 'pptxgenjs';
import slideApi from '@api/slide'
import images from 'chat-list/utils/image';
/**
 * Execute pptxgenjs code in the browser to generate PPT slides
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
    // Merge code chunks
    let finalCode = code;

    if (code_chunks && code_chunks.length > 0) {
        finalCode = code_chunks.join('\n');
    }

    // If code is incomplete, do not execute yet
    if (is_complete === false) {
        return `Code chunk ${chunk_index} received. Waiting for remaining code chunks before execution.`;
    }

    if (!finalCode) {
        return `Sorry! I can't generate the slide code.`;
    }

    const resMsg = buildChatMessage(`${explain}\n\`\`\`javascript\n${finalCode}\n\`\`\``, 'text');
    context.appendMsg(resMsg);

    try {
        let executableCode = finalCode;

        // Remove markdown code block wrapper if present
        const codeBlockMatch = executableCode.match(/```(?:javascript|js)?\s*([\s\S]*?)```/);
        if (codeBlockMatch) {
            executableCode = codeBlockMatch[1].trim();
        }

        // Create pptxgen instance and set image cache
        const pres = new pptxgen();
        const imageCache = images.values();
        if (imageCache) {
            (pres as any).imageCache = imageCache;
        }

        // Check if the code contains an async function main(pres) definition
        const hasMainFunc = /async\s+function\s+main\s*\(\s*pres\s*\)/.test(executableCode);

        let result: any;

        if (hasMainFunc) {
            // Preserve the function definition and call it
            const execFunc = new Function('pres', `
                ${executableCode}
                return main(pres);
            `);
            result = await execFunc(pres);
        } else {
            // Fallback: wrap raw code in async IIFE
            const execFunc = new Function('pres', `
                return (async function(pres) {
                    ${executableCode}
                })(pres)
            `);
            result = await execFunc(pres);
        }

        if (result && typeof result === 'string') {
            // Trigger download of the generated PPTX file
            try {
                await slideApi.insertSlidesFromBase64?.(result);
            } catch (e) {
                const blob = base64ToBlob(result, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'presentation.pptx';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            }
            return `Slide generated successfully! The PPT file has been downloaded.`;
        }

        return `Slide code executed, but no valid base64 result was returned.`;
    } catch (error: any) {
        console.error('Create slide error:', error);
        return `Failed to generate slide: ${error.message}`;
    }
};

export default {
    type: 'function',
    name: 'create_slide',
    icon: Presentation,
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
                "description": "Array of JavaScript code fragments for pptxgenjs.",
                "items": {
                    "type": "string",
                    "description": "pptxgenjs code fragments, the same as code field rules. Wrap code in async function main(pres) { ... }"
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
                "description": "Explain the slide code using user's language"
            },
        },
        "required": []
    },
    func
} as unknown as ITool;
