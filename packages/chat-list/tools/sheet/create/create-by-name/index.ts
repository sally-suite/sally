
import sheet from '@api/sheet';
// import second from 'tes'
import instruction from './instruction.md'
import { ITool } from 'chat-list/types/plugin';
import { arrayToMarkdownTable } from 'chat-list/utils';

export const func = async ({ table_name, table_headers, table_data }: { table_name: string, table_headers: string[], table_data: string[][] }) => {
    debugger;
    await sheet.initSheet(table_name, table_headers);
    const values = table_data;
    debugger;
    await sheet.setValues(values, table_name);
    return `Table name: ${table_name}\nTable data:\n${arrayToMarkdownTable(values)}`
}

export default {
    name: 'create_by_name',
    description: instruction,
    parameters: {
        "type": "object",
        "properties": {
            "table_name": {
                "type": "string",
                "description": `Table name`
            },
            "table_headers": {
                "type": "array",
                "description": `Table headers`,
                "items": {
                    "type": "string"
                },
            },
            "table_data": {
                "type": "array",
                "description": `Table data without headers,a two-dimensional array`,
                "items": {
                    "type": "array",
                    "items": {
                        "type": "string"
                    }
                }
            }
        },
        "required": ['table_name', 'table_headers', 'table_data']
    },
    func
} as unknown as ITool;