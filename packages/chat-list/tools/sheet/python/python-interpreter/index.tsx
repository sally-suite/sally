/* eslint-disable no-inner-declarations */
import { ChatState, ITool } from "chat-list/types/plugin";
import instruction from './instruction.md';
import { buildChatMessage, extractCodeFromMd } from "chat-list/utils";
import { createXlsxFile, prepareFolder, writeFile, runFunction, renderFilesToMarkdown } from '../util';

/**
 * Code generation and run it in Python
 */
export const func = async ({ script, explain, context }: { script: string, explain: string, context: ChatState }) => {
    // const code = extractCodeFromMd(script);
    if (!script) {
        return `Sorry! I can't generate the script code`;
    }
    const code = extractCodeFromMd(script);
    const resMsg = buildChatMessage(`${explain}\n\`\`\`python\n${code}\n\`\`\``, 'text');
    const { appendMsg } = context;
    appendMsg(resMsg);
    try {
        const wboutArrayBuffer = await createXlsxFile();
        await prepareFolder(['/input'], false)
        await prepareFolder(['/output'], true)
        await writeFile('/input/data.xlsx', wboutArrayBuffer);
        const result = await runFunction(code, 'main');
        const fileContents = await renderFilesToMarkdown('/output');
        if (!fileContents || fileContents.length <= 0) {
            return `Script run completed, here is execution result:${result}`;
        }
        let summary = '';
        for (let i = 0; i < fileContents.length; i++) {
            const { name, content } = fileContents[i];
            const resMsg = buildChatMessage(`${content}`, 'text');
            context?.appendMsg(resMsg);

            if (name.endsWith('xlsx')) {
                summary += `Task completed, let user check result and update data to sheet.`;
            } else {
                summary += `Task completed, here is execution result:\n${content}`;
            }
        }
        return summary;
        /*
        const fileNames = await listFiles('/output');
        if (fileNames && fileNames.length > 0) {
            // JavaScript 从文件系统中读取修改后的文件
            for (let i = 0; i < fileNames.length; i++) {
                const path = fileNames[i];
                const matchResult = /\/?([^/]+)(?=\.\w+$)/.exec(path);
                const fileName = matchResult ? matchResult[1] : path;
                const ext = path.split('.').pop();

                if (ext === 'xlsx') {
                    const datas = await readXlsxFileToJson(path);
                    const markTable = datas.map((data) => {
                        return `${arrayToMarkdownTable(data)}`
                    }).join('\n');

                    const resMsg = buildChatMessage(`Here is new data:\n${markTable}\n${explain}`, 'text');
                    context?.appendMsg(resMsg);
                    // render table
                } else if (ext === 'png' || ext == 'jpeg') {
                    // render image
                    const base64Image = await readFileToBase64Image(path)
                    const url = image.set(base64Image)
                    const msg = `Here is chart image: ${fileName}\n![${fileName}](${url})\n${explain}`;

                    const resMsg = buildChatMessage(msg, 'text');
                    context?.appendMsg(resMsg);

                } else if (ext === 'txt') {
                    const text = await readFileToText(path)
                    console.log(text)
                    const resMsg = buildChatMessage(`Here is execution result:\n${text}\n${explain}`, 'text');
                    context?.appendMsg(resMsg);
                }
            }
        } else {
            const resMsg = buildChatMessage(`Here is execution result:\n${result}\n${explain}`, 'text');
            context?.appendMsg(resMsg);
        }*/

    } catch (e) {
        console.error(e);
        return `Script run failed, Exception:${e.message}`;
    }
}

export default {
    type: 'function',
    name: 'python_interpreter',
    description: "Generate python code to fulfill user's sheet data editing needs.",
    parameters: {
        "type": "object",
        "properties": {
            "script": {
                "type": "string",
                "description": instruction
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
