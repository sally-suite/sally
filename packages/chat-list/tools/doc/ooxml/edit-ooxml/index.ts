import { ChatState, ITool } from "chat-list/types/plugin";
import { buildChatMessage } from "chat-list/utils";
import { Code2 } from 'lucide-react';
import * as ooxmlApi from 'chat-list/utils/ooxml-tools';
import docApi from "@api/doc";
import scriptDescription from './promps/script-description.md';

/**
 * Strip 'async function main(ooxmlApi, handle, log) { ... }' wrapper
 * so the code can run inside our own async main.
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
        return `Sorry! No code provided for OOXML editing.`;
    }

    const resMsg = buildChatMessage(explain, 'text');
    appendMsg(resMsg);

    let handle: ReturnType<typeof ooxmlApi.parseOoxml> | null = null;

    try {
        // Fetch OOXML from the document via platform API
        if (!docApi.getOoxml) {
            return `Sorry! OOXML retrieval is not supported on this platform.`;
        }
        const ooxml = await docApi.getOoxml();
        if (!ooxml) {
            return `Sorry! Failed to retrieve OOXML from the document.`;
        }
        let executableCode = stripMainFunction(code);

        // Remove markdown code block wrapper if present
        const codeBlockMatch = executableCode.match(/```(?:javascript|js)?\s*([\s\S]*?)```/);
        if (codeBlockMatch) {
            executableCode = codeBlockMatch[1].trim();
        }

        const logs: string[] = [];
        const log = (...args: any[]) => {
            logs.push(args.map(a =>
                typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)
            ).join(' '));
        };

        // Pre-parse the OOXML so the code doesn't need to
        handle = ooxmlApi.parseOoxml(ooxml);

        // Execute user code with ooxmlApi, pre-parsed handle, and log function
        const execFunc = new Function('ooxmlApi', 'handle', 'log', `
            return (async function main(ooxmlApi, handle, log) {
                ${executableCode}
            })(ooxmlApi, handle, log)
        `);
        const result = await execFunc(ooxmlApi, handle, log);

        let response: string;

        if (result !== undefined) {
            // User returned something — treat as query result
            response = typeof result === 'string'
                ? result
                : JSON.stringify(result, null, 2);
        } else {
            // User modified the document — write back and return serialized OOXML
            const modifiedXml = ooxmlApi.serializeOoxml(handle);
            if (docApi.updateOoxml) {
                await docApi.updateOoxml(modifiedXml);
            }
            response = `OOXML document updated successfully.`;
        }

        if (logs.length > 0) {
            response += `\n\n[Logs]\n${logs.join('\n')}`;
        }

        return response;
    } catch (error: any) {
        console.error('OOXML tool error:', error);
        return `Failed to process OOXML: ${error.message}`;
    } finally {
        if (handle) {
            ooxmlApi.disposeHandle(handle);
        }
    }
};

export default {
    type: 'function',
    name: 'run_ooxml_code',
    icon: Code2,
    description: "Run custom JavaScript to query and modify the document's OOXML. The code receives ooxmlApi (full API), handle (pre-parsed DOM), and log(). If the code returns a value, it is treated as query results. If nothing is returned, the modified OOXML is automatically written back. Use for complex operations: bulk style changes, formula manipulation (OMath inside w:r), cross-references, track changes, multi-step transforms.",
    parameters: {
        "type": "object",
        "properties": {
            "code": {
                "type": "string",
                "description": "The OOXML editing/query script (JavaScript code). DO NOT wrap your code in a function. " + scriptDescription
            },
            'explain': {
                "type": "string",
                "description": "Short explanation of what this script does (e.g., 'Replacing all instances of old company name', 'Extracting all heading texts')."
            },
        },
        "required": [
            "code",
            "explain"
        ]
    },
    func
} as unknown as ITool;
