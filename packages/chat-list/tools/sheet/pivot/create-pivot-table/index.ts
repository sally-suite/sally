import sheetApi from '@api/sheet';
import { ChatState, ITool } from 'chat-list/types/plugin';
import { buildChatMessage } from 'chat-list/utils';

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
]

const SHOW_AS = [
    'DEFAULT',
    'PERCENT_OF_ROW_TOTAL',
    'PERCENT_OF_COLUMN_TOTAL',
    'PERCENT_OF_GRAND_TOTAL',
]

interface IPivotTableParams {
    title?: string;
    source_range?: string;
    rows?: string[];
    columns?: string[];
    values?: IValuesParams[];
    filters?: string[];
    explanation?: string;
    context?: ChatState
}


interface IValuesParams {
    title: string;
    summarize_by: string;
    show_as: string;
}


export async function func(agrs: IPivotTableParams = {}) {
    const {
        title = '',
        source_range = '',
        rows = [],
        columns = [],
        values = [],
        filters = [],
        explanation = '',
        context
    } = agrs;
    const content = `
**${title || 'Pivot table design'}:**

- Rows: ${rows.join(', ') || 'None'}
- Columns: ${columns.join(', ') || 'None'}
- Values: ${values.map(p => `${p.title}<${p.summarize_by},${p.show_as}>`).join(', ') || 'None'}
- Filters: ${filters.join(', ') || 'None'}

**Explanation:**

${explanation}`

    context.appendMsg(buildChatMessage(content, 'text', 'assistant'));
    await sheetApi.createPivotTable({ title, source_range, rows, columns, values, filters })
    return 'Task completed';
}

export default {
    "type": 'function',
    "name": "generate_pivot_table",
    "description": `Recommend pivot table designs based on worksheet data and user needs.`,
    "tip": "create pivot table for me, I want to ",
    "parameters": {
        "type": "object",
        "properties": {
            "title": {
                "type": "string",
                "description": `Pivot table title`
            },
            "source_range": {
                "type": "string",
                "description": `Source data range,in A1Notation`
            },
            "rows": {
                "type": "array",
                "description": `used to group rows,the value is strictly from sheet headers`,
                "items": {
                    "type": 'string'
                }
            },
            "columns": {
                "type": "array",
                "description": `showing unique values from a data field,the value is strictly from sheet headers`,
                "items": {
                    "type": "string"
                }
            },
            "values": {
                "type": "array",
                "description": `useful for grouping and categorizing data`,
                "items": {
                    "type": "object",
                    "properties": {
                        "title": {
                            "type": "string",
                            "description": `Value title,the value is strictly from sheet headers`
                        },
                        "summarize_by": {
                            "type": "string",
                            "description": `Summarize by, Options:${SUMMRIZE_FUNCTIONS.join(', ')}`
                        },
                        "show_as": {
                            "type": "array",
                            "description": `Show as, Options:${SHOW_AS.join(', ')}`,
                            "items": {
                                "type": "string"
                            }
                        }
                    }
                }
            },
            "filters": {
                "type": "array",
                "description": "The value is from sheet headers, used to filter the data",
                "items": {
                    "type": "string"
                }
            },
            "explanation": {
                "type": "string",
                "description": "Explanation of pivot table design"
            }
        },
        "required": [
            "title",
            "source_range",
            "rows",
            "values",
            "explanation"
        ]
    },
    func
} as ITool;