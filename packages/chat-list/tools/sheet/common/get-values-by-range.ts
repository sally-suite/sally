import { getValuesByRange } from 'chat-list/service/sheet';
import { ITool } from 'chat-list/types/plugin';
import { arrayToMarkdownTable } from 'chat-list/utils/common';

export async function main({ sheet_name, range, include_formulas }: { sheet_name: string, range: string, include_formulas: boolean }) {
    const result = await getValuesByRange(range, 0, 0, 0, sheet_name, include_formulas); // 0,0,0,0 = all rows and columns
    // When row count exceeds the limit, return a sample slice only
    if (result.length > 5000) {
        return `The data exceeds 5000 rows, this is only first 10 rows example, \n\nTable address: ${range}\n\nTable data example:\n\n${arrayToMarkdownTable(result.slice(0, 10))}`
    }
    return `Table address: ${range}\n\nTable data:\n\n${arrayToMarkdownTable(result)}`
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
            },
            "include_formulas": {
                "type": "boolean",
                "description": `Include formulas in the data, default is false`
            }
        },
        "required": [
            // "sheet_name",
            "range",
            "include_formulas"
        ]
    },
    func: main
} as ITool;