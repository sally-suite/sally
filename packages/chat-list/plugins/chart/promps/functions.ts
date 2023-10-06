import { ChartTypes } from 'chat-list/types/chart'

export default function funcs(titles: string[]) {
    return [
        {
            "name": "addChart",
            "description": `Create a chart according user's input,parameters include chart type, chart title, xAxisTitle, yAxisTitle,yAxisTitles, and other options, Columns incluce:${titles.join(',')}`,
            "parameters": {
                "type": "object",
                "properties": {
                    "type": {
                        "type": "string",
                        "description": `Chart type value include :${ChartTypes.join(',')}`
                    },
                    "title": {
                        "type": "string",
                        "description": `Generate title according user's input`
                    },
                    "xAxisTitle": {
                        "type": "string",
                        "description": `Column name corresponding to the X-axis`
                    },
                    "yAxisTitles": {
                        "type": "array",
                        "description": `Column names user selected to show in chart at Y-axis`,
                        "items": {
                            "type": "string"
                        }
                    }
                },
                "required": [
                    "type",
                    "title",
                    "xAxisTitle",
                    "yAxisTitles"
                ],
                "additionalProperties": true
            }
        }
    ]
}