import sheetApi from '@api/sheet';
import { ITool } from 'chat-list/types/plugin';
import { ChartTypes } from 'chat-list/types/chart';
import { LineChart } from 'lucide-react';
import image from 'chat-list/utils/image';

interface ICreatePivotChartParams {
    pivot_table_name?: string;
    pivot_sheet_name?: string;
    target_sheet?: string;
    target_address?: string;
    chart_name?: string;
    chart_type?: string;
    width?: number;
    height?: number;
}

export async function func(args: ICreatePivotChartParams) {
    const {
        pivot_table_name,
        pivot_sheet_name,
        target_sheet,
        target_address,
        chart_name,
        chart_type,
        width,
        height
    } = args;

    const chart = await sheetApi.createPivotChart({
        pivot_table_name,
        pivot_sheet_name,
        target_sheet,
        target_address,
        chart_name,
        chart_type,
        width,
        height
    });

    if (chart) {
        let result = `Pivot chart '${chart.title}' created.`;
        if (chart.image) {
            const imgId = Math.random().toString(36).substring(2, 9);
            const url = await image.set(chart.image, `pivot.chart/${imgId}`);
            result += `\n\n![${chart.title}](${url})`;
        }
        return result;
    }
    return "Failed to create pivot chart.";
}

export default {
    "type": "function",
    "name": "create_pivot_chart",
    "description": "Create a pivot chart based on an existing pivot table to visualize the summarized data.",
    "tip": "Create a pivot chart from an existing pivot table.",
    "icon": LineChart,
    "parameters": {
        "type": "object",
        "properties": {
            "pivot_table_name": {
                "type": "string",
                "description": "The name of the source pivot table."
            },
            "pivot_sheet_name": {
                "type": "string",
                "description": "The name of the sheet containing the source pivot table."
            },
            "target_sheet": {
                "type": "string",
                "description": "The name of the sheet where the chart will be placed."
            },
            "target_address": {
                "type": "string",
                "description": "The cell address (e.g., 'A1') where the top-left corner of the chart will be placed."
            },
            "chart_name": {
                "type": "string",
                "description": "The title of the chart."
            },
            "chart_type": {
                "type": "string",
                "description": "The type of chart to create.",
                "enum": ChartTypes
            },
            "width": {
                "type": "number",
                "description": "Width of the chart in pixels."
            },
            "height": {
                "type": "number",
                "description": "Height of the chart in pixels."
            }
        },
        "required": [
            "pivot_sheet_name",
            "pivot_table_name",
            "target_sheet",
            "target_address",
            "chart_name",
            "chart_type"
        ]
    },
    func
} as ITool;