



import { LANGUAGE_MAP } from 'chat-list/data/translate/languages';
import { translateSheetByGpt } from 'chat-list/service/translate';
import { ILangItem } from 'chat-list/types/translate';
import { ITool } from 'chat-list/types/plugin';


export const main: ITool['func'] = async ({ targetLanguage, tone, sheetName, sheetNumber }: { targetLanguage: string, tone: string, sheetName: string, sheetNumber: number }): Promise<string> => {
    let lng: ILangItem;
    if (targetLanguage) {
        lng = LANGUAGE_MAP.find((p) => p.value === targetLanguage);
    }
    if (!lng) {
        lng = LANGUAGE_MAP.find((p) => p.text === targetLanguage);
    }
    await translateSheetByGpt('', lng.text, 'new-sheet', tone, sheetName, sheetNumber)
    return 'Task completed.'
}

export default {
    "name": "translateSheet",
    "description": `Translate sheet data or selection range to target language`,
    "parameters": {
        "type": "object",
        "properties": {
            "targetLanguage": {
                "type": "string",
                "description": `Target language code`
            },
            "tone": {
                "type": "string",
                "description": `Tone of translation`
            },
            "sheetName": {
                "type": "string",
                "description": `Sheet name`
            },
            "sheetNumber": {
                "type": "string",
                "description": `Sheet number`
            },
        },
        "required": [
            "targetLanguage"
        ]
    },
    func: main
} as unknown as ITool;