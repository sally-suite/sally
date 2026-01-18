



import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
export const main: ITool['func'] = async (): Promise<any> => {
    const text = await docApi.getDocumentContent();
    return text;
};

export default {
    "name": "get_tab_content",
    "description": "Get browser tab content if user want to summarize,translate,reply email,make titles,ask some questions,etc.",
    "parameters": {
        "type": "object",
        "properties": {},
        "required": []
    },
    func: main
} as unknown as ITool;