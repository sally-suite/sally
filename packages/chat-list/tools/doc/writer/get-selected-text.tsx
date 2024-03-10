



import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc'
import getSelectTextDesc from './get-selected-text.md'
export const main: ITool['func'] = async (): Promise<any> => {
    const text = await docApi.getSelectedText();
    return text;
}

export default {
    "name": "get_selected_text",
    "description": getSelectTextDesc,
    "parameters": {
        "type": "object",
        "properties": {},
        "required": []
    },
    func: main
} as unknown as ITool;