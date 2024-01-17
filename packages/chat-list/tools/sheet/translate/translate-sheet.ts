



import { LANGUAGE_MAP } from 'chat-list/data/translate/languages';
import { translateSheetByGpt } from 'chat-list/service/translate';
import { ILangItem } from 'chat-list/types/translate';
import { ITool } from 'chat-list/types/plugin';


export const main: ITool['func'] = async ({ target_language, tone, sheet_name, sheet_number }: { target_language: string, tone: string, sheet_name: string, sheet_number: number }): Promise<string> => {
    let lng: ILangItem;
    if (target_language) {
        lng = LANGUAGE_MAP.find((p) => p.value === target_language);
    }
    if (!lng) {
        lng = LANGUAGE_MAP.find((p) => p.text === target_language);
    }
    await translateSheetByGpt('', lng.text, 'new-sheet', tone, sheet_name, sheet_number)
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