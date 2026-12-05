
import sheet from '@api/sheet';
// import second from 'tes'
import instruction from './instruction.md';
import { ChatState, ITool } from 'chat-list/types/plugin';
import { arrayToMarkdownTable, buildChatMessage, columnNum2letter, letter2columnNum } from 'chat-list/utils';
import { FieldConfig } from 'chat-list/types/field';
import { DataValidationColConfig } from 'chat-list/types/api/sheet';
import { Grid3X3 } from 'lucide-react';


interface ICreateByNameParams {
    sheet_name: string,
    table_headers: string[],
    table_rows: string[][],
    context: ChatState,
    // from: Sender,
    table_column_options: FieldConfig[],
    address?: string;
}
export function getColConfig(fields: FieldConfig[]): DataValidationColConfig[] {
    const titles = fields
        // .filter((p) => typeof p !== 'string')
        .map((field: FieldConfig, index) => {
            if (typeof field === 'string') {
                return null;
            }
            return {
                col: index,
                ...field,
            };
        })
        .filter((p) => !!p);
    return titles as unknown as DataValidationColConfig[];
}
export const func = async ({ sheet_name, table_headers, table_rows, table_column_options = [], context, address }: ICreateByNameParams) => {
    // console.log(table_column_options)
    const sheetName = await sheet.initSheet(sheet_name, [], { active: true });
    if (!table_headers || table_headers.length <= 0) {
        return `The sheet ${sheetName} has been created.`;
    }
    const values = [table_headers].concat(table_rows);
    await sheet.setValues(values, sheetName, address);
    let rangeAddress = '';
    if (address) {
        const match = address.match(/^([A-Z]+)(\d+)$/);
        if (match) {
            const startCol = letter2columnNum(match[1]);
            const startRow = parseInt(match[2], 10);
            const endRow = startRow + values.length - 1;
            const endCol = startCol + values[0].length - 1;
            rangeAddress = `${match[1]}${startRow}:${columnNum2letter(endCol)}${endRow}`;
        } else {
            // Fallback if address format is unexpected, though user input should validation ideally, but here we just construct standard range
            rangeAddress = `A1:${columnNum2letter(values[0].length - 1)}${values.length}`;
        }
    } else {
        rangeAddress = `A1:${columnNum2letter(values[0].length - 1)}${values.length}`;
    }

    await sheet.formatTable(undefined, sheetName, rangeAddress);
    if (table_column_options.length > 0) {
        const colConfig = table_headers.map((name, index) => {
            const field = table_column_options.find(p => p.name == name);
            if (!field || !field.options || field.options.length <= 0) {
                return null;
            }
            return {
                col: index,
                type: typeof table_rows[0][index],
                options: field.options || []
            };
        }).filter((p) => !!p) as unknown as DataValidationColConfig[];
        if (colConfig.length > 0) {
            await sheet.setDataValidationAfterRow(1, colConfig, [], sheetName, rangeAddress);
        }
    }

    const result = `${sheetName}\n${arrayToMarkdownTable(values)}`;
    context.appendMsg(buildChatMessage(result, 'text', 'assistant'));

    const finalAddress = `${sheetName}!${rangeAddress}`;
    return `The table ${sheetName} has been created. address: ${finalAddress}`;


};

export default {
    name: 'create_table',
    description: instruction,
    tip: 'create a table about ',
    icon: Grid3X3,
    parameters: {
        "type": "object",
        "properties": {
            "sheet_name": {
                "type": "string",
                "description": `Sheet name`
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
                "description": `Table rows, at least one row. Formulas are supported, e.g., "=SUM(A1:A10)"`,
                "items": {
                    "type": "array",
                    "items": {
                        "type": "string"
                    }
                }
            },
            "table_column_options": {
                "type": "array",
                "description": `Table column options,if no options then return empty array.`,
                "items": {
                    "type": "object",
                    "properties": {
                        "name": {
                            "type": "string",
                            "description": `Column header name`
                        },
                        "options": {
                            "type": "array",
                            "description": `Column options`,
                            "items": {
                                "type": "string"
                            }
                        }
                    }
                }
            },
            "address": {
                "type": "string",
                "description": `The address of the table, e.g. A1`
            }
        },
        "required": ['sheet_name', 'table_headers', 'table_rows', 'table_column_options']
    },
    func
} as unknown as ITool;