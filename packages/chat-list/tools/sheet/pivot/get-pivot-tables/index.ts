import sheetApi from '@api/sheet';
import { ChatState, ITool } from 'chat-list/types/plugin';
import { arrayToMarkdownTable } from 'chat-list/utils';

const SUMMRIZE_FUNCTIONS = [
    'SUM',
    'AVERAGE',
    'MAX',
    'MIN',
    'COUNT',
    'COUNTA',
    'COUNTUNIQUE',
    'MEDIAN',
    'PRODUCT',
    'STDEV',
    'STDEVP',
    'VAR',
    'VARP'
];

const SHOW_AS = [
    'DEFAULT',
    'PERCENT_OF_ROW_TOTAL',
    'PERCENT_OF_COLUMN_TOTAL',
    'PERCENT_OF_GRAND_TOTAL',
];

interface IPivotTableParams {
    sheet_name?: string;
}


interface IValuesParams {
    column: number;
    title: string;
    summarize_by: string;
    show_as: string;
}


export async function func(agrs: IPivotTableParams = {}) {
    const {
        sheet_name = '',
    } = agrs;

    const res = await sheetApi.getPivotTables({
        sheetName: sheet_name,
    });
    if (res) {
        let result = '';
        if (res.length > 0) {
            res.forEach((item) => {
                result += `Pivot table name: ${item.pivotTableName}, address: ${item.address}`;
                result += `\n\nPivot table values:\n\n${arrayToMarkdownTable(item.values as any, true)}`;
            });
        }
        return "Task done,\n\n" + result;
    }
    return "Task done,";
}

export default {
    "type": "function",
    "name": "get_pivot_tables",
    "description": "Get all pivot tables in target sheet.",
    "tip": "Get all pivot tables in target sheet.",
    "parameters": {
        "type": "object",
        "properties": {
            "sheet_name": {
                "type": "string",
                "description": "Name of the sheet."
            }
        },
        "required": [
            "sheet_name"
        ]
    },
    func
} as ITool;