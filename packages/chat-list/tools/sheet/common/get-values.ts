import sheetApi from '@api/sheet';
import { ITool } from 'chat-list/types/plugin';

export async function main({ sheet_name }: { sheet_name: string }) {
    return sheetApi.getValues(0, sheet_name);
}

export default {
    "type": 'function',
    "name": "get_values",
    "description": `Get the user's currently selected table data in sheet,If no sheet is specified, the default is the current sheet.`,
    "parameters": {
        "type": "object",
        "properties": {
            "sheet_name": {
                "type": "string",
                "description": `Sheet name`
            },
        },
        "required": [
            "sheet_name"
        ]
    },
    func: main
} as ITool;