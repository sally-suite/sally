import { getValuesByRange } from 'chat-list/service/sheet';
import { ITool } from 'chat-list/types/plugin';

export async function main({ sheet_name, range }: { sheet_name: string, range: string }) {
    const result = await getValuesByRange(range, 0, 0, 0, sheet_name); // 0,0,0,0 means get all rows and columns
    return JSON.stringify(result);
}

export default {
    "type": 'function',
    "name": "get_values_by_range",
    "description": `Get table data in sheet by range,If no sheet is specified, the default is the current sheet.`,
    "parameters": {
        "type": "object",
        "properties": {
            "sheet_name": {
                "type": "string",
                "description": `Sheet name`
            },
            "range": {
                "type": "string",
                "description": `Range, such as A1:Z100`
            }
        },
        "required": [
            "sheet_name",
            "range"
        ]
    },
    func: main
} as ITool;