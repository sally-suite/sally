



import { ChatState, ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc'
import { searchStore } from 'chat-list/utils/vertor';
import { IChatMessage } from 'chat-list/types/message';
import { buildChatMessage } from 'chat-list/utils';
// import getSelectTextDesc from './get-selected-text.md'
export const main: ITool['func'] = async ({
    // is_summarize = false,
    // is_make_titles = false,
    message,
    context
}: {
    is_summarize: boolean,
    is_make_titles: boolean,
    message: IChatMessage,
    context: ChatState
}): Promise<any> => {
    // const { appendMsg } = context;
    // const content = message.content;
    const text = await docApi.getDocumentContent();
    return text;
    // let result = '';
    // if (text.length > 1500) {
    //     const texts = await searchStore('article', text, content, 3);
    //     result = texts.join('\n');
    //     const refer = `#### Reference:\n\n` + result;
    //     appendMsg(buildChatMessage(refer, 'text', 'assistant'));
    // } else {
    //     result = text;
    // }
    // return result

}

export default {
    "name": "get_document_content",
    "description": "Get document content if the user wants to process it, such as: summarize, translate, make titles, ask some questions,etc.",
    "parameters": {
        "type": "object",
        "properties": {
            // "is_summarize": {
            //     "type": "boolean",
            //     "description": "Whether to summarize the document"
            // },
            // "is_make_titles": {
            //     "type": "boolean",
            //     "description": "Whether to make titles for the document"
            // }
        },
        "required": [
            // "is_summarize",
            // "is_make_titles"
        ]
    },
    func: main
} as unknown as ITool;