import { ChartTypes } from 'chat-list/types/chart';
import { ChatState, ITool } from 'chat-list/types/plugin';
import description from './description.md';
import { addChart } from '../add-chart'
import { getHeaderList } from 'chat-list/service/sheet';
import { buildChatMessage } from 'chat-list/utils';
// import { buildChatMessage } from 'chat-list/utils';
// import { buildChatMessage } from 'chat-list/utils';
export async function main({ charts_params = [], context, from }: { charts_params: any[], from: any, context: ChatState }) {
    // console.log(JSON.stringify(charts_params));
    const headers = await getHeaderList();
    if (!headers || headers.length === 0 || headers.every((item) => item === '' || item === undefined)) {
        const msg = "I'm sorry, I can't detect the table header, you need to select the data range first.";
        context.appendMsg(buildChatMessage(msg, 'text', 'assistant', from));
        throw new Error(msg);
    }

    const results = []
    for (let i = 0; i < charts_params.length; i++) {
        const param = charts_params[i];

        const result = await addChart(param)
        results.push(result);
    }
    const msg = results.join('\n');
    // context.appendMsg(buildChatMessage(msg, 'text', 'assistant', from));
    return `Here are all charts: \n${msg}`;
}

export default {
    "type": 'function',
    "name": "recommend_charts",
    "description": description + '\n' + `Chart type value include :${ChartTypes.join(',')}`,
    "parameters": {
        "type": "object",
        "properties": {
            "charts_params": {
                "type": "array",
                "description": `Chart creation parameter array,Recommend three charts based on your knowledge and current data`,
                "items": {
                    "type": "object",
                    "properties": {
                        "type": {
                            "type": "string",
                            "description": `Chart type`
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
                }
            }
        },
        "required": [
            "charts_params"
        ]
    },
    func: main
} as unknown as ITool;