import sheetApi from '@api/sheet';
import { ChatState, ITool } from 'chat-list/types/plugin';
import { buildChatMessage } from 'chat-list/utils';
import { ChartTypeKeys, ChartTypes } from 'chat-list/types/chart';
import description from './description.md';
import { LineChart } from 'lucide-react';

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
    rows?: number[];
    columns?: number[];
    values?: IValuesParams[];
    filters?: number[];
    explanation?: string;
    context?: ChatState;
    chartConfigs?: {
        chartType: any;
        titleSuffix: string;
    }[]
}


interface IValuesParams {
    index: number;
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
        chartConfigs = [],
        context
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
    await sheetApi.createPivotTable({ title, source_range, rows, columns, values, filters, chartConfigs })
    return explanation;
}

export default {
    "type": 'function',
    "name": "generate_pivot_table",
    "description": description,
    "tip": "create pivot table for me, I want to ",
    "icon": LineChart,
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
                "description": `used to group rows,the value is strictly from sheet header number`,
                "items": {
                    "type": 'number'
                }
            },
            // "columns": {
            //     "type": "array",
            //     "description": `showing unique values from a data field,the value is strictly from sheet header number`,
            //     "items": {
            //         "type": "number"
            //     }
            // },
            "values": {
                "type": "array",
                "description": `useful for grouping and categorizing data`,
                "items": {
                    "type": "object",
                    "properties": {
                        "index": {
                            "type": "number",
                            "description": `Value title,the value is strictly from sheet header number`
                        },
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
                "description": "The value is from sheet header number, used to filter the data",
                "items": {
                    "type": "number"
                }
            },
            "chartConfigs": {
                "type": "array",
                "description": "Chart configs",
                "items": {
                    "type": "object",
                    "description": "Chart configs",
                    "properties": {
                        "chartType": {
                            "type": "string",
                            "description": `Chart type, Options: ${ChartTypes.join(', ')}`
                        },
                        "titleSuffix": {
                            "type": "string",
                            "description": "Chart title"
                        }
                    }
                },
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