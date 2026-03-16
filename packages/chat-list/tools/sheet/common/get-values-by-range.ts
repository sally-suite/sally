import { getValuesByRange } from 'chat-list/service/sheet';
import { ITool } from 'chat-list/types/plugin';
import { arrayToMarkdownTable } from 'chat-list/utils/common';

export async function main({ sheet_name, range }: { sheet_name: string, range: string }) {
    const result = await getValuesByRange(range, 0, 0, 0, sheet_name); // 0,0,0,0 means get all rows and columns
    // 如果数据超过一万行，只给示例数据，并返回告知数据超过一万行，这是示例数据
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
            }
        },
        "required": [
            // "sheet_name",
            "range"
        ]
    },
    func: main
} as ITool;