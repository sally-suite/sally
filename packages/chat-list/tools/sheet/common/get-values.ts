import { getValues } from 'chat-list/service/sheet';
import { ITool } from 'chat-list/types/plugin';
// import { arrayToMarkdownTable } from 'chat-list/utils';

export async function main({ sheet_name, limit, range, include_formulas }: { sheet_name: string, limit: number, range: string, include_formulas: boolean }) {
    const result = await getValues(limit, sheet_name, {
        range: range as 'all' | 'selection',
        includeFormulas: include_formulas
    });
    // if (result.length > 100) {
    //     return `Sorry, your table has more than 100 rows, Please select a data range and ensure it does not exceed 100 rows.`
    // }
    return JSON.stringify(result);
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
            "limit": {
                "type": "number",
                "description": `Limit the number of rows to get`
            },
            "range": {
                "type": "string",
                "description": `all range or selection range,value is 'all' or 'selection', means user selected table or whole table`
            },
            "include_formulas": {
                "type": "boolean",
                "description": `Include formulas in the data, default is false`
            }
        },
        "required": [
            "sheet_name"
        ]
    },
    func: main
} as ITool;