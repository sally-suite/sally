import { ChatState, ITool } from "chat-list/types/plugin";
import instruction from './instruction.md';
// import { publish } from 'chat-list/msb/public'
import sheetApi from '@api/sheet';
import { runPython } from 'chat-list/service/python'
import { blobToBase64Image, buildChatMessage, isBase64 } from "chat-list/utils";
import { getValues } from "chat-list/service/sheet";
import image from 'chat-list/service/image';

/**
 * Code generation and run it in Google Apps Script
 */
export const func = async ({ script, explain, context }: { script: string, explain: string, context: ChatState }) => {
    // const code = extractCodeFromMd(script);
    if (script) {
        const resMsg = buildChatMessage(`${explain}\n\`\`\`\n${script}\n\`\`\``, 'text');
        context.appendMsg(resMsg);
        const values = await getValues();
        const result = await runPython(script, values);
        console.log(result)
        let tarValues = result
        if (typeof result === 'object') {
            tarValues = result.toString()
        }
        // await sheetApi.setValues(result);
        if (tarValues) {
            if (isBase64(tarValues)) {
                // 把base64字符串转成图片Data URL字符串
                // const base64Image = await blobToBase64Image(new Blob([tarValues], { type: 'image/png' }));
                const url = image.set(tarValues)
                const chartMsg = buildChatMessage(`Here is chart image: [chart]\n![chart](${url})\n${explain}`, 'text');
                context.appendMsg(chartMsg);
                return `Here is chart image: [chart]\n![chart](${url})\n${explain}`;
            }
            return `The script execution result is ${JSON.stringify(tarValues)}.`
        }
        return 'Script run completed.';

    } else {
        return `Sorry! I can't generate the script code`;
    }
}

export default {
    type: 'function',
    name: 'python_create_chart',
    description: instruction,
    parameters: {
        "type": "object",
        "properties": {
            "script": {
                "type": "string",
                "description": `Python code with main function,must return chart base64 string.  `
            },
            'explain': {
                "type": "string",
                "description": `Explain the python code`
            },
        },
        "required": ['script', 'explain']
    },
    func
} as unknown as ITool;
