import { ChatState, ITool } from "chat-list/types/plugin";
import { buildChatMessage } from "chat-list/utils";
import { Search } from 'lucide-react';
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

/**
 * Build a read-only API object exposing only query/read methods.
 * Mutation methods (replaceText, setAttribute, insertFragment, deleteNode, cloneNode)
 * and serialization methods are intentionally excluded.
 */
function buildQueryApi() {
    return {
        // Query
        queryOoxml: ooxmlApi.queryOoxml,

        // Text extraction
        extractText: ooxmlApi.extractText,
        findMappingAtOffset: ooxmlApi.findMappingAtOffset,
        findMappingsByText: ooxmlApi.findMappingsByText,

        // Node resolution
        buildNodePath: ooxmlApi.buildNodePath,
        resolveNodeByPath: ooxmlApi.resolveNodeByPath,

        // Namespace helpers
        KNOWN_NAMESPACES: ooxmlApi.KNOWN_NAMESPACES,
        resolveNamespace: ooxmlApi.resolveNamespace,
        createNSResolver: ooxmlApi.createNSResolver,

        // Utility
        stripNoiseAttrs: ooxmlApi.stripNoiseAttrs,
        OoxmlToolError: ooxmlApi.OoxmlToolError,
    };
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
        return `Sorry! No code provided for OOXML query.`;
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

        // Build read-only API — only query methods, no mutation
        const queryApi = buildQueryApi();

        // Execute user code with read-only API, pre-parsed handle, and log function
        const execFunc = new Function('ooxmlApi', 'handle', 'log', `
            return (async function main(ooxmlApi, handle, log) {
                ${executableCode}
            })(ooxmlApi, handle, log)
        `);
        const result = await execFunc(queryApi, handle, log);

        // Build response
        let response: string;

        if (result === undefined || result === null) {
            response = `Query completed but no result was returned. Did you forget to use \`return\`?`;
        } else {
            response = typeof result === 'string'
                ? result
                : JSON.stringify(result, null, 2);
        }

        if (logs.length > 0) {
            response += `\n\n[Logs]\n${logs.join('\n')}`;
        }

        return response;
    } catch (error: any) {
        console.error('OOXML query error:', error);
        return `Failed to query OOXML: ${error.message}`;
    } finally {
        if (handle) {
            ooxmlApi.disposeHandle(handle);
        }
    }
};

export default {
    type: 'function',
    name: 'query_ooxml',
    icon: Search,
    description: "Run custom JavaScript to query and inspect the document's OOXML structure. The code receives a read-only ooxmlApi (query methods only), a pre-parsed handle, and log(). Use for: finding nodes by XPath, extracting text with OOXML mappings, inspecting element attributes, counting elements, locating specific styled content. Results must be returned. This tool NEVER modifies the document.",
    parameters: {
        "type": "object",
        "properties": {
            "code": {
                "type": "string",
                "description": "The OOXML query script (JavaScript code). DO NOT wrap your code in a function. " + scriptDescription
            },
            'explain': {
                "type": "string",
                "description": "Short explanation of what this query does (e.g., 'Finding all Heading 2 paragraphs', 'Checking document structure for tables')."
            },
        },
        "required": [
            "code",
            "explain"
        ]
    },
    func
} as unknown as ITool;
