



import { translateSheetByGpt } from 'chat-list/service/translate';
import { ITool } from 'chat-list/types/plugin';

export const main: ITool['func'] = async ({ target_language, tone, sheet_name, sheet_number }: { target_language: string, tone: string, sheet_name: string, sheet_number: number }): Promise<string> => {

    await translateSheetByGpt('', target_language, 'new-sheet', tone, sheet_name, sheet_number)
    return 'Task completed.'
}

export default {
    "name": "translate_sheet",
    "description": `Translate sheet data or selection range to target language`,
    "parameters": {
        "type": "object",
        "properties": {
            "target_language": {
                "type": "string",
                "description": `Target language code`
            },
            "tone": {
                "type": "string",
                "description": `Tone of translation`
            },
            "sheet_name": {
                "type": "string",
                "description": `Sheet name`
            },
            "sheet_number": {
                "type": "string",
                "description": `Sheet number`
            },
        },
        "required": [
            "target_language"
        ]
    },
    func: main
} as unknown as ITool;