/* eslint-disable no-inner-declarations */
import { ChatState, ITool } from "chat-list/types/plugin";
import instruction from './instruction.md';
import { buildChatMessage, extractCodeFromMd } from "chat-list/utils";
import { prepareFolder, runFunction, readFileToBase64, listFiles, initEnv, readFilesToData } from 'chat-list/tools/sheet/python/util';
import CardDownloadFile from 'chat-list/components/card-download-from-python';

import slideApi from '@api/slide';
import React from "react";

/**
 * Code generation and run it in Python
 */
export const func = async ({ script, explain, context }: { script: string, explain: string, context: ChatState }) => {
    // const code = extractCodeFromMd(script);

    if (!script) {
        return `Sorry! I can't generate the script code`;
    }

    await initEnv(['python-pptx'])

    const code = extractCodeFromMd(script);
    const resMsg = buildChatMessage(`${explain}\n\`\`\`python\n${code}\n\`\`\``, 'text');
    const { appendMsg, platform } = context;
    appendMsg(resMsg);

    // const wboutArrayBuffer = await createXlsxFile();
    // await prepareFolder(['/input'], false)

    await prepareFolder(['/output'], true);
    // await writeFile('/input/data.xlsx', wboutArrayBuffer);
    await runFunction(code, 'main');

    const outputFiles = await listFiles('/output');
    const homeFiles = await listFiles('/home/pyodide');
    const fileNames = outputFiles.concat(homeFiles);
    if (!fileNames || fileNames.length <= 0) {
        return 'Create presentation failed!';
    }

    const path = fileNames[0];
    const ext = path.split('.').pop();

    if (ext === 'pptx') {
        if (platform === 'google') {
            const outputFiles = await readFilesToData('/output', false);
            const homeFiles = await readFilesToData('/home/pyodide', false);
            const downMsg = buildChatMessage(<CardDownloadFile files={outputFiles.concat(homeFiles)} />, 'card', 'assistant');
            appendMsg(downMsg);
        }
        const data = await readFileToBase64(path, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
        await slideApi.insertSlidesFromBase64(data)
        return 'Task completed!';
    }

    return 'Create presentation failed!';
}

export default {
    type: 'function',
    name: 'python_interpreter',
    description: "Run Python to genderate Presentation.",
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
