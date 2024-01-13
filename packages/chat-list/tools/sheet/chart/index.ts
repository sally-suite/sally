import { chatByPrompt } from 'chat-list/service/message';
import { buildGoogleChartPrompt } from './util';
import sheetApi from '@api/sheet';
import instruction from './promps/instruction.md';
import image from 'chat-list/service/image';

export const chart = async (input: string): Promise<string> => {
    const { prompt, tools } = await buildGoogleChartPrompt();
    const result = await chatByPrompt(prompt, input, tools);
    const { tool_calls, content } = result;
    if (!tool_calls || tool_calls?.length <= 0) {
        return content;
    }
    const function_call = tool_calls?.[0].function;

    const {
        type = '',
        title = '',
        x_axis_title = '',
        y_axis_title = '',
        y_axis_titles = []
    } = JSON.parse(function_call.arguments);

    const chartImageUrl = await sheetApi.AddChart(type, title, x_axis_title, y_axis_title, y_axis_titles, 'false');
    const url = image.set(chartImageUrl)
    return `
![${title}](${url})
`
}

chart.meta = {
    name: 'chart',
    description: instruction,
    parameters: {
        "type": "object",
        "properties": {
            "content": {
                "type": "string",
                "description": `User input message`
            },
        },
        "required": ['content']
    }
}
export default chart;