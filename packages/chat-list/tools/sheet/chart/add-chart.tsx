import { ChartTypes } from 'chat-list/types/chart';
import sheetApi from '@api/sheet';
import image from 'chat-list/service/image';
import { ITool } from 'chat-list/types/plugin';
import { buildChatMessage } from 'chat-list/utils';
import CardChart from 'chat-list/components/card-chart'
import React from 'react';
let current = 0;

const width = 360;
const height = 240;
const gap = 10;

const positions: number[][] = [];
// 5 row and 3 column charts layout
const rows = 5, cols = 3;
for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
        positions.push([j * (width + gap) + 30, i * (height + gap) + 30]);
    }
}

// const options = { "type": "Pie", "title": "Sales Distribution", "x_axis_title": "City", "y_axis_titles": ["Sales"] };

export const transferGoogleChart = (options: any): any => {
    try {
        return buildChatMessage(
            <CardChart options={options} autoAdd={false} />,
            'card',
            'assistant'
        );
    } catch (err) {
        return buildChatMessage(`I'm sorry, I can't deal with your request.`, 'text', 'assistant');
    }
};

export async function addChart(agrs: any = {}) {
    const {
        type = '',
        title = '',
        x_axis_title = '',
        y_axis_title = '',
        y_axis_titles = [],
        position = undefined,
        explanation = ''
    } = agrs;

    let tarPosition = position;
    if (!tarPosition) {
        tarPosition = positions[current]
        current++;
        if (current > positions.length - 1) {
            current = 0;
        }
    }
    try {
        const chartImageUrl = await sheetApi.AddChart(type, title, x_axis_title, y_axis_title, y_axis_titles, 'false', tarPosition);
        const url = image.set(chartImageUrl, `google.chart/${title}`)
        return `Here is ${title} chart image: [${title}]\n![${title}](${url})\n${explanation}`;
    } catch (e) {
        throw new Error(`There are some errors when adding chart,errors:${e.message}`);
    }
}

export default {
    "type": 'function',
    "name": "add_chart",
    "description": `Create a chart according user's input,parameters include chart type, chart title, xAxisTitle, yAxisTitle,yAxisTitles, and other options, return a image link.`,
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
            "x_axis_title": {
                "type": "string",
                "description": `Column name corresponding to the X-axis`
            },
            "y_axis_titles": {
                "type": "array",
                "description": `Column names user selected to show in chart at Y-axis`,
                "items": {
                    "type": "string"
                }
            },
            "explanation": {
                "type": "string",
                "description": "Explanation about this chart."
            }
        },
        "required": [
            "type",
            "title",
            "x_axis_title",
            "y_axis_titles",
            "explanation"
        ]
    },
    func: addChart
} as ITool;