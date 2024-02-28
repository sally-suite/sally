
import sheet from '@api/sheet';
// import second from 'tes'
import instruction from './instruction.md'
import { ChatState, ITool } from 'chat-list/types/plugin';
import { arrayToMarkdownTable, buildChatMessage } from 'chat-list/utils';
import { Sender } from 'chat-list/types/message';

interface ICreateByNameParams {
    table_name: string,
    table_headers: string[],
    table_rows: string[][],
    context: ChatState,
    from: Sender
}

export const func = async ({ table_name, table_headers, table_rows, context, from }: ICreateByNameParams) => {
    await sheet.initSheet(table_name);
    const values = [table_headers].concat(table_rows);
    await sheet.setValues(values, table_name);
    await sheet.formatTable();

    const result = `Table name: ${table_name}\nTable data:\n${arrayToMarkdownTable(values)}`;
    // context.appendMsg(buildChatMessage(result, 'text', 'assistant', from))

    return `The table ${table_name} has been created.\n${result}`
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
            "table_rows": {
                "type": "array",
                "description": `Table rows,if no data rows then return some sample data rows`,
                "items": {
                    "type": "array",
                    "items": {
                        "type": "string"
                    }
                }
            }
        },
        "required": ['table_name', 'table_headers', 'table_rows']
    },
    func
} as unknown as ITool;