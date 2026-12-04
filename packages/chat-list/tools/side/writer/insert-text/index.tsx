



import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { ChatState } from "chat-list/types/plugin";
import { buildHtml } from 'chat-list/utils';

// import getSelectTextDesc from './get-selected-text.md'
export const main: ITool['func'] = async ({ text, context }: { text: string, context: ChatState }): Promise<any> => {

    const html = await buildHtml(text, true);
    await docApi.insertText(html, { text, type: 'html' });

    return 'Task done.';
};

export default {
    "name": "insert_text",
    "description": "Write text in Markdown format to a rich-text editor or email app at the cursor position.",
    "parameters": {
        "type": "object",
        "properties": {
            "text": {
                "type": "string",
                "description": "Text in markdown format, support mermaid diagram, formula in latex format"
            }
        },
        "required": [
            "text"
        ]
    },
    func: main
} as unknown as ITool;