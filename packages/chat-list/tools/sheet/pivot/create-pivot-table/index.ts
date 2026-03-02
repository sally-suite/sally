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
    pivot_table_name?: string;
    source_range?: string;
    target_sheet?: string;
    target_address?: string;
    rows?: number[];
    columns?: number[];
    values?: IValuesParams[];
    filters?: number[];
    context?: ChatState;
}


interface IValuesParams {
    column: number;
    title: string;
    summarize_by: string;
    show_as: string;
}


export async function func(agrs: IPivotTableParams = {}) {
    const {
        pivot_table_name = '',
        source_range = '',
        rows = [],
        columns = [],
        values = [],
        filters = [],
        context,
        target_sheet,
        target_address
    } = agrs;
    //     const content = `
    // **${title || 'Pivot table design'}:**

    // - Rows: ${rows.join(', ') || 'None'}
    // - Columns: ${columns.join(', ') || 'None'}
    // - Values: ${values.map(p => `${p.title}<${p.summarize_by},${p.show_as}>`).join(', ') || 'None'}
    // - Filters: ${filters.join(', ') || 'None'}

    // **Explanation:**

    // ${explanation}`

    //     context.appendMsg(buildChatMessage(content, 'text', 'assistant'));
    // console.log({ title, source_range, rows, columns, values, filters, chartConfig })
    const res = await sheetApi.createPivotTable({
        pivot_table_name,
        source_range,
        rows,
        columns: [],
        values,
        filters,
        target_sheet,
        target_address
    });
    if (res) {
        // console.log(chart)
        let result = '';
        if (res.address) {
            result += `Pivot table created at "${res.address}"`;
        }

        if (res.pivotTableName) {
            if (res.pivotTableName === pivot_table_name) {
                result += `, Pivot table name is "${res.pivotTableName}"`;
            } else if (res.pivotTableName !== pivot_table_name) {
                result += `, Pivot table name is not "${pivot_table_name}", it is "${res.pivotTableName}"`
            }
        }

        if (res.values && res.values.length > 0) {
            result += `\n\nHere is pivot table values:\n\n${arrayToMarkdownTable(res.values as any, true)}`;
        }
        // context.appendMsg(buildChatMessage(result, 'text', 'assistant'));
        return "Task done," + result;
    }
    return "Task done,";
}

export default {
    "type": "function",
    "name": "create_pivot_table",
    "description": "Create a pivot table to analyze and summarize data by organizing fields into rows, columns, values and filters. The resulting table will show aggregated values (like sum, average, count) at intersections of row and column groups. Prefer to use rows as the x-axis",
    "tip": "Create a pivot table to analyze and summarize your data. Specify how you want to organize, summarize, and display the information.",
    "parameters": {
        "type": "object",
        "properties": {
            "pivot_table_name": {
                "type": "string",
                "description": "Name of the pivot table."
            },
            "source_range": {
                "type": "string",
                "description": "Source data range in A1 notation (e.g., 'A1:H50' or 'Sheet1!A1:H50'), only one data range."
            },
            "target_sheet": {
                "type": "string",
                "description": "Target sheet name to create pivot table."
            },
            "target_address": {
                "type": "string",
                "description": "Target address to create pivot table."
            },
            "rows": {
                "type": "array",
                "description": "Column numbers (1-based) to group rows. For example,prefer to use rows,if your first column is your grouping field, use 1.",
                "items": {
                    "type": "number",
                    "minimum": 1,
                    "description": "Column number (starting from 1) to use as a row group"
                },
                "minItems": 1
            },
            "columns": {
                "type": "array",
                "description": "Column numbers (1-based) to create column headers. Each unique value in these columns will become a column header.Default is empty,don't set numbers as column headers",
                "items": {
                    "type": "number",
                    "minimum": 1,
                    "description": "Column number (starting from 1) to use for column headers,it's value is not same as rows"
                }
            },
            "values": {
                "type": "array",
                "description": "Metrics to calculate and display in the pivot table cells",
                "items": {
                    "type": "object",
                    "properties": {
                        "column": {
                            "type": "number",
                            "description": "Column number (starting from 1) containing the values to summarize",
                            "minimum": 1
                        },
                        "title": {
                            "type": "string",
                            "description": "Display title for this value column, must not be the same as source column header.",
                            "minLength": 1
                        },
                        "summarize_by": {
                            "type": "string",
                            "description": `Aggregation function to apply to the values. Options: ${SUMMRIZE_FUNCTIONS.join(', ')}`,
                            "enum": SUMMRIZE_FUNCTIONS
                        },
                        "show_as": {
                            "type": "string",
                            "description": `Optional display transformations to apply to the values. Default is DEFAULT `,
                            "enum": SHOW_AS
                        }
                    },
                    "required": ["column", "title", "summarize_by"]
                },
                "minItems": 1
            },
            "filters": {
                "type": "array",
                "description": "Column numbers (1-based) to add as filter fields above the pivot table",
                "items": {
                    "type": "number",
                    "minimum": 1,
                    "description": "Column number (starting from 1) to use as a filter"
                }
            }
        },
        "required": [
            "pivot_table_name",
            "source_range",
            "rows",
            "values",
            "target_sheet",
            "target_address"
        ]
    },
    func
} as ITool;