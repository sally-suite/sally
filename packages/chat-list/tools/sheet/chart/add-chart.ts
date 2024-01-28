import { ChartTypes } from 'chat-list/types/chart';
import sheetApi from '@api/sheet';
import image from 'chat-list/service/image';
import { ITool } from 'chat-list/types/plugin';

let positionY = 0;
let positionX = 0;
const h = 13;
const w = 5;
export async function addChart(agrs: any = {}) {
    const {
        type = '',
        title = '',
        x_axis_title = '',
        y_axis_title = '',
        y_axis_titles = [],
        position = undefined
    } = agrs;
    let tarPosition = position;
    if (!tarPosition) {
        tarPosition = [positionY + 2, positionX + 2]
        if (positionY >= 1 * h) {
            if (positionX >= 1 * w) {
                positionX = 0;
                positionY = 0;
            } else {
                positionX += w;
            }
        } else {
            positionY += h;
        }

    }
    console.log(tarPosition)
    const chartImageUrl = await sheetApi.AddChart(type, title, x_axis_title, y_axis_title, y_axis_titles, 'false', tarPosition);
    const url = image.set(chartImageUrl)
    return `Here is ${title} chart image: [${title}]\n![${title}](${url})`;
}

export default {
    "type": 'function',
    "name": "add_chart",
    "description": `Create a chart  according user's input,parameters include chart type, chart title, xAxisTitle, yAxisTitle,yAxisTitles, and other options, return a image link.`,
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
            }
        },
        "required": [
            "type",
            "title",
            "x_axis_title",
            "y_axis_titles"
        ]
    },
    func: addChart
} as ITool;