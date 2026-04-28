import { ChatState, ITool } from "chat-list/types/plugin";
import instruction from './promps/instruction.md';
import scriptDescription from './promps/script-description.md';
import { buildChatMessage, base64ToBlob } from "chat-list/utils";
import { Presentation } from 'lucide-react';
import pptxgen from 'pptxgenjs';
import slideApi from '@api/slide'
import images from 'chat-list/utils/image';
import { uploadFile } from "chat-list/utils/file";

async function downloadFile(result: string, name: string) {
    const blob = base64ToBlob(result, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');

    // 1. Local browser download
    try {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${name}.pptx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    } catch (e) {
        console.error('Browser download failed', e);
    }

    // 2. Upload to get link
    try {
        const downloadUrl = await uploadFile(blob, name, 'pptx');
        return downloadUrl;
    } catch (e) {
        console.error('Upload failed', e);
        return '';
    }
}

/**
 * Execute pptxgenjs code in the browser to generate PPT slides
 */
const chunkStore = new Map<string, string[]>();
export const func = async ({
    name,
    code_chunk,
    is_complete = true,
    chunk_id,
    chunk_index = 0,
    explain = '',
    context
}: {
    name: string;
    code_chunk?: string,
    is_complete?: boolean,
    chunk_id?: string,
    chunk_index?: number,
    explain: string,
    context: ChatState
}) => {
    const { appendMsg, docType } = context;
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
            let downloadUrl = '';

            if (docType === 'slide') {
                try {
                    await slideApi.insertSlidesFromBase64?.(result);
                } catch (e) {
                    console.error('Failed to insert slides into document:', e);
                }
            }

            try {
                downloadUrl = await downloadFile(result, name);
            } catch (e) {
                console.error('Failed to process download:', e);
            }

            if (downloadUrl) {
                return `Slide generated successfully! You can <a href="${downloadUrl}" target="_blank">download it</a>`;
            }
            return `Slide generated successfully!`;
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
            "name": {
                "type": "string",
                "description": "Presentation file name, without extension. Use a concise and descriptive name. Avoid special characters (e.g. \\ / : * ? \" < > |) that are invalid in file systems."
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
            "code_chunk": {
                "type": "string",
                "description": "A part of the slide generation script (JavaScript code for pptxgenjs). DO NOT wrap your code in a function. All chunks will be concatenated in order to form the final script body. " + scriptDescription
            },
            "is_complete": {
                "type": "boolean",
                "description": "Whether the code is complete. Set to false if more code will be generated in next calls. Default is true. Only executes when true.",
                "default": true
            },
            'explain': {
                "type": "string",
                "description": "Slide content explanation."
            },
        },
        "required": [
            "name",
            "chunk_id",
            "chunk_index",
            "code_chunk",
            "is_complete",
            "explain"
        ]
    },
    func
} as unknown as ITool;
