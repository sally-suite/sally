// import sheetApi from '@api/sheet';
import { ITool } from 'chat-list/types/plugin';
import { arrayToMarkdownTable } from 'chat-list/utils';

export async function main({ table_data, sheet_name }: { table_data: string[][], sheet_name: string }) {
    // await sheetApi.setValues(table_data, sheet_name);
    if (table_data.length === 0) {
        return `Sorry, No data need to update.`
    }
    return `Here is table data:\n${arrayToMarkdownTable(table_data)}\n,show data to user,and tell user click on Insert button under the table to update data to sheet.`; // 返回表格数据，以便在聊天窗口中显示
}

export default {
    "type": 'function',
    "name": "set_values",
    "description": `Set the data to sheet,If no sheet is specified, the default is the current sheet.`,
    "parameters": {
        "type": "object",
        "properties": {
            "table_data": {
                "type": "array",
                "description": `Table data,include headers,is a two-dimensional array`,
                "items": {
                    "type": "array",
                    "items": {
                        "type": "string"
                    }
                }
            },
            "sheet_name": {
                "type": "string",
                "description": `Sheet name`
            },
        },
        "required": [
            "table_data",
            "sheet_name"
        ]
    },
    func: main
} as unknown as ITool;