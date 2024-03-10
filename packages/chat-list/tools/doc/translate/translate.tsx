



import { ChatState, ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc'
import { buildTransLateDocMessages } from 'chat-list/service/doc';
import { IMessageBody } from 'chat-list/types/chat';



export const main: ITool['func'] = async ({ target_language, tone, context }: { target_language: string, tone: string, context: ChatState }): Promise<any> => {
    const text = await docApi.getSelectedText();

    const messages = buildTransLateDocMessages(
        text,
        '',
        target_language,
        tone
    ) as IMessageBody[];

    const result = await context.chat({
        messages,
        temperature: 0,
    });

    return result.content;

}

export default {
    "name": "translate_doc",
    "description": `Translate document or selection text to target language`,
    "parameters": {
        "type": "object",
        "properties": {
            "target_language": {
                "type": "string",
                "description": `Target language`
            },
            "tone": {
                "type": "string",
                "description": `Tone of translation`
            }
        },
        "required": [
            "target_language"
        ]
    },
    func: main
} as unknown as ITool;