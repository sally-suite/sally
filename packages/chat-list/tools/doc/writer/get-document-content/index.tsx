



import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc'
// import getSelectTextDesc from './get-selected-text.md'
export const main: ITool['func'] = async (): Promise<any> => {
    const text = await docApi.getDocumentContent();
    return text;
}

export default {
    "name": "get_document_content",
    "description": "Get document content if the user wants to process it,such as:sumarize this docuemnt,make titles for this docuemnt,etc.",
    "parameters": {
        "type": "object",
        "properties": {},
        "required": []
    },
    func: main
} as unknown as ITool;