



import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc'
// import getSelectTextDesc from './get-selected-text.md'
export const main: ITool['func'] = async ({ text }: { text: string }): Promise<any> => {
    console.log('insert_text', text)
    await docApi.insertText(text, { type: 'text' });
    return 'Task completed.'
}

export default {
    "name": "insert_text",
    "description": "Write text to document at cursor position in markdown format.",
    "parameters": {
        "type": "object",
        "properties": {
            "text": {
                "type": "string",
                "description": "Text to write to document in markdown format."
            }
        },
        "required": [
            "text"
        ]
    },
    func: main
} as unknown as ITool;