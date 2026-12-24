



import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { ChatState } from "chat-list/types/plugin";
import { buildHtml, sanitizeText } from 'chat-list/utils';

// import getSelectTextDesc from './get-selected-text.md'
export const main: ITool['func'] = async ({ text, replace, context }: { text: string, replace?: boolean, context: ChatState }): Promise<any> => {

    const { platform } = context;
    const position = replace ? 'Replace' : undefined;
    const content = sanitizeText(text);
    if (platform == 'office') {
        await docApi.insertText(content, { type: 'text', position });
    } else if (platform == 'google') {
        const html = await buildHtml(content, true);
        await docApi.insertText(html, { text: content, type: 'html', position });
    } else {
        await docApi.insertText(content, { type: 'text', position });
    }
    return 'Task done.';
};

export default {
    "name": "insert_text",
    "description": "Write text to document at cursor position in markdown format. IMPORTANT: For content longer than 2000 characters, use append_text_chunk + commit_text_insert instead to avoid JSON truncation errors.",
    "parameters": {
        "type": "object",
        "properties": {
            "text": {
                "type": "string",
                "description": "Text to write to document in markdown format, support mermaid diagram, formula in latex format"
            },
            "replace": {
                "type": "boolean",
                "description": "Whether to replace the currently selected text. If true, the selected text will be replaced; if false or not specified, the text will be inserted at the cursor position."
            }
        },
        "required": [
            "text"
        ]
    },
    func: main
} as unknown as ITool;