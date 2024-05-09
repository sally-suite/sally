



import { ITool } from 'chat-list/types/plugin';
// import getSelectTextDesc from './get-selected-text.md'
export const main: ITool['func'] = async (): Promise<any> => {
    const selection = window.getSelection();
    if (selection && selection.toString().length > 0) {
        const selectedText = selection.toString();
        return selectedText;
    } else {
        return 'No text selected';
    }
}

export default {
    "name": "get_page_content",
    "description": "Get document content if the user wants to process it,such as:sumarize this docuemnt,make titles for this docuemnt,etc.",
    "parameters": {
        "type": "object",
        "properties": {},
        "required": []
    },
    func: main
} as unknown as ITool;