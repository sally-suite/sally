import { ChatState, ITool } from "chat-list/types/plugin";
import instruction from './promps/instruction.md';
import scriptDescription from './promps/script-description.md';
import { buildChatMessage, base64ToBlob } from "chat-list/utils";
import { Presentation } from 'lucide-react';
import pptxgen from 'pptxgenjs';
import slideApi from '@api/slide'
import images from 'chat-list/utils/image';
// import { uploadFile } from "chat-list/utils/file";
import { getProjectFileService } from 'chat-list/service/file';

async function downloadFile(result: string, fileName: string) {
    const blob = base64ToBlob(result, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');

    // 1. Local browser download
    try {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${fileName}.pptx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    } catch (e) {
        console.error('Browser download failed', e);
    }

    // 2. Upload to get link
    // try {
    //     const downloadUrl = await uploadFile(blob, fileName, 'pptx', 'user-slides');
    //     return downloadUrl;
    // } catch (e) {
    //     console.error('Upload failed', e);
    //     return '';
    // }
}

/**
 * Strip `return await pres.write(...)` from a code chunk.
 * When multiple chunks are concatenated, only the LAST chunk should
 * contain the final write/return statement. If an intermediate chunk
 * includes it, the function will return early and the remaining slides
 * will never be generated.
 */
function stripWriteReturn(code: string): string {
    // Match patterns like:
    //   return await pres.write({ outputType: 'base64' });
    //   return await pres.write({outputType:"base64"});
    // Also handles optional semicolons and whitespace variations.
    return code.replace(
        /\s*return\s+await\s+pres\.write\s*\(\s*\{[^}]*\}\s*\)\s*;?/g,
        ''
    ).trim();
}

/**
 * Ensure async IIFEs are awaited. If the LLM generates `(async function () { ... })();` 
 * or `(async () => { ... })();`, it runs concurrently when concatenated. 
 * This adds `await` to prevent page content loss or execution order issues.
 */
function ensureAwait(code: string): string {
    let result = code.replace(/\(\s*async\s+function/g, 'await (async function');
    result = result.replace(/\(\s*async\s*\(\s*\)\s*=>/g, 'await (async () =>');
    result = result.replace(/await\s+await/g, 'await');
    return result;
}

/**
 * Built-in helper functions injected into the slide code sandbox.
 *
 * These used to live in the prompt as code the LLM had to copy into every
 * `code_chunk`. Models frequently forgot to include the definitions, causing
 * "iconToPng is not defined" runtime errors. They are now injected as a
 * prelude when the generated code is executed.
 *
 * NOTE: `function` declarations (not `const`) are used on purpose — if the
 * model still embeds its own definition, the hoisted re-declaration overrides
 * ours instead of throwing a "Identifier already declared" SyntaxError.
 */
export const RUNTIME_PRELUDE = `
function iconToPng(svg, color = "000000", size = 256) {
  return new Promise((resolve, reject) => {
    const styledSvg = String(svg)
      .replace(/currentColor/g, '#' + color)
      .replace(/width="\\d+"/, 'width="' + size + '"')
      .replace(/height="\\d+"/, 'height="' + size + '"');

    const blob = new Blob([styledSvg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, size, size);
      const dataUrl = canvas.toDataURL('image/png');
      URL.revokeObjectURL(url);
      resolve(dataUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to render icon"));
    };
    img.src = url;
  });
}

function svgToDataUri(svg) {
  return "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svg)));
}
`;

/**
 * Execute pptxgenjs code in the browser to generate PPT slides
 */
const chunkStore = new Map<string, string[]>();
export const func = async ({
    file_name = 'presentation',
    code_chunk,
    is_complete = true,
    chunk_id,
    chunk_index = 0,
    explain = '',
    context
}: {
    file_name: string;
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
            const testCode = store.map(chunk => stripWriteReturn(chunk)).join('\n');
            let executableCode = testCode.replace(/```(?:javascript|js|typescript|ts)?\n?/g, '').replace(/```\n?/g, '').trim();
            executableCode = ensureAwait(executableCode);

            try {
                const pres = new pptxgen();
                // pres.layout = 'LAYOUT_WIDE'; // Use large format by default
                pres.imageCache = async (path: string) => {
                    const cache = await images.get(path);
                    if (cache) {
                        return cache;
                    } else {
                        console.warn(`Image not found in cache for path: ${path}`);
                        return undefined;
                    }
                }
                const hasMainFunc = /async\s+function\s+main\s*\(\s*pres\s*\)/.test(executableCode);
                if (hasMainFunc) {
                    const execFunc = new Function('pres', `${RUNTIME_PRELUDE}\n${executableCode}\nreturn main(pres);`);
                    await execFunc(pres);
                } else {
                    const execFunc = new Function('pres', `${RUNTIME_PRELUDE}\nreturn (async function(pres) {\n${executableCode}\n})(pres)`);
                    await execFunc(pres);
                }
            } catch (error: any) {
                console.error('Test execution error:', error);
                store.splice(chunk_index, 1);
                return `Execution error in chunk ${chunk_index}: ${error.message}. Please fix the code and regenerate this chunk (chunk_id: ${chunk_id}, chunk_index: ${chunk_index}).`;
            }

            return `Code chunk ${chunk_index} received and tested successfully. Waiting for remaining code chunks before execution.`;
        }

        // Strip return/write statements from ALL chunks — we will append
        // the write call ourselves after concatenation.
        finalCode = store.map(chunk => stripWriteReturn(chunk)).join('\n');
        finalCode += "\nreturn await pres.write({ outputType: 'base64' });";
    } else {
        if (code_chunk) {
            finalCode = stripWriteReturn(code_chunk);
            finalCode += "\nreturn await pres.write({ outputType: 'base64' });";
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
        let executableCode = finalCode.replace(/```(?:javascript|js|typescript|ts)?\n?/g, '').replace(/```\n?/g, '').trim();
        executableCode = ensureAwait(executableCode);

        // Create pptxgen instance and set image cache
        const pres = new pptxgen();
        pres.layout = 'LAYOUT_WIDE'; // Use large format by default
        pres.imageCache = async (path: string) => {
            const cache = await images.get(path);
            if (cache) {
                return cache;
            } else {
                console.warn(`Image not found in cache for path: ${path}`);
                return undefined;
            }
        }
        // Check if the code contains an async function main(pres) definition
        const hasMainFunc = /async\s+function\s+main\s*\(\s*pres\s*\)/.test(executableCode);

        let result: any;

        if (hasMainFunc) {
            // Preserve the function definition and call it
            const execFunc = new Function('pres', `
                ${RUNTIME_PRELUDE}
                ${executableCode}
                return main(pres);
            `);
            result = await execFunc(pres);
        } else {
            // Fallback: wrap raw code in async IIFE
            const execFunc = new Function('pres', `
                ${RUNTIME_PRELUDE}
                return (async function(pres) {
                    ${executableCode}
                })(pres)
            `);
            result = await execFunc(pres);
        }

        if (result && typeof result === 'string') {
            if (docType === 'slide') {
                try {
                    await slideApi.insertSlidesFromBase64?.(result);
                } catch (e) {
                    console.error('Failed to insert slides into document:', e);
                }
            }
            
            // if (docType !== 'chat') {
            //     try {
            //        await downloadFile(result, file_name);
            //     } catch (e) {
            //         console.error('Failed to process download:', e);
            //     }
            // }

            // Save to file system only when in chat mode
            try {
                const fileService = getProjectFileService();
                const blob = base64ToBlob(result, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
                const filePath = `${file_name}.pptx`;
                await fileService.writeBinary(filePath, blob, {
                    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
                });
                const savedMsg = buildChatMessage(`Slide saved to file: ${filePath}`, 'text');
                appendMsg(savedMsg);
                return `Slide generated successfully! slide is saved to file: ${filePath} in project file list.`;
            } catch (e) {
                console.error('Save to file system failed:', e);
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
            "file_name": {
                "type": "string",
                "description": "Presentation file name in English, without extension. Use a concise and descriptive name (e.g., 'market-report'). This ensures URL compatibility and avoids encoding issues."
            },
            "chunk_id": {
                "type": "string",
                "description": "Unique identifier for this code generation task. 🔴 CRITICAL: Use the EXACT SAME chunk_id for ALL chunks of the same PPT generation task. Do NOT change or increment it between calls — only chunk_index should change. Different chunk_id values create separate, independent stores that will NEVER be merged."
            },
            "chunk_index": {
                "type": "number",
                "description": "Index of this chunk (0-based). Increment sequentially for each new chunk: 0, 1, 2, 3... Do NOT skip numbers or use the same index twice for the same chunk_id.",
                "default": 0
            },
            "code_chunk": {
                "type": "string",
                "description": "A part of the slide generation script (JavaScript code for pptxgenjs). You MUST wrap your code chunk in an `await (async function() { ... })();` IIFE to ensure proper sequential execution of asynchronous tasks like icon loading. All chunks will be concatenated in order. Do NOT include `return await pres.write(...)` in your code — it will be appended automatically after all chunks are merged. " + scriptDescription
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
            "file_name",
            "chunk_id",
            "chunk_index",
            "code_chunk",
            "is_complete",
            "explain"
        ]
    },
    func
} as unknown as ITool;